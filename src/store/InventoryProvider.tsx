import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import {
  categoryDeleteError,
  supplierDeleteError,
  validateCategory,
  validateEmployeeName,
  validateSupplier,
} from "@/lib/inventory/catalog";
import { applyMovementQuantityCorrection, createEmptyState, createId, movementAdjustsCell, movementRemoteError, postMovement, removeMaterial, saveMaterial, validateMovementCorrection } from "@/lib/inventory/inventory";
import {
  deleteCategory,
  deleteMaterial,
  deleteSupplier,
  insertCategory,
  insertEmployee,
  insertMaterial,
  insertMovement,
  insertSupplier,
  loadRemoteState,
  clearNeedsRestock,
  flagNeedsRestock,
  markRestocked,
  replaceMaterialOffers,
  saveCommonItems,
  updateCategory,
  updateEmployee,
  updateMaterial,
  correctMovementQuantity,
  updateMovementText,
  updateSupplier,
} from "@/lib/inventory/remote";
import { notifyLocationRefresh } from "@/lib/inventory/locationsRemote";
import { supabase } from "@/lib/supabase/client";
import { toast } from "sonner";
import type {
  Category,
  CategoryDraft,
  CategoryErrors,
  Employee,
  EmployeeErrors,
  InventoryState,
  Material,
  MaterialDraft,
  MaterialErrors,
  Movement,
  MovementCorrectionDraft,
  MovementDraft,
  MovementErrors,
  MovementTextErrors,
  Supplier,
  SupplierDraft,
  SupplierErrors,
  SupplierOfferInput,
  SupplierProduct,
} from "@/lib/inventory/types";

export interface InventoryContextValue {
  ready: boolean;
  loadError: string | null;
  state: InventoryState;
  persistError: string | null;
  reload: () => Promise<void>;
  postMovement: (draft: MovementDraft) => Promise<{ ok: true; movement: Movement } | { ok: false; errors: MovementErrors }>;
  saveMovementText: (
    id: string,
    draft: MovementCorrectionDraft,
  ) => Promise<{ ok: true; movement: Movement } | { ok: false; errors: MovementTextErrors }>;
  saveMaterial: (
    draft: MaterialDraft,
    offers: SupplierOfferInput[],
    id?: string,
  ) => Promise<{ ok: true; material: Material } | { ok: false; errors: MaterialErrors; materialId?: string }>;
  removeMaterial: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  saveCategory: (
    draft: CategoryDraft,
    id?: string,
  ) => Promise<{ ok: true; category: Category } | { ok: false; errors: CategoryErrors }>;
  removeCategory: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  saveSupplier: (
    draft: SupplierDraft,
    id?: string,
  ) => Promise<{ ok: true; supplier: Supplier } | { ok: false; errors: SupplierErrors }>;
  removeSupplier: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  saveEmployee: (
    name: string,
    id?: string,
  ) => Promise<{ ok: true; employee: Employee } | { ok: false; errors: EmployeeErrors }>;
  setEmployeeActive: (id: string, active: boolean) => Promise<{ ok: true; employee: Employee } | { ok: false; error: string }>;
  /** Star or unstar a CZ code in Common. Updates the screen immediately, then upserts app_settings. */
  setCommonItem: (czCode: string, starred: boolean) => void;
  /** Flag or clear the manual needs-restock mark. Clearing does not write a restocked date. */
  setNeedsRestock: (materialId: string, flagged: boolean) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** Tick the open flag off and keep that cycle in the restock history. */
  markRestocked: (materialId: string) => Promise<{ ok: true } | { ok: false; error: string }>;
}

const InventoryContext = createContext<InventoryContextValue | null>(null);

function sameCodes(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((code, index) => code === right[index]);
}

const REALTIME_TABLES = ["categories", "materials", "suppliers", "supplier_products", "stock_movements", "app_settings", "restock_log", "po_receipts", "tool_checkouts"] as const;

export function InventoryProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [persistError, setPersistError] = useState<string | null>(null);
  const [state, setState] = useState<InventoryState>(() => createEmptyState());
  const [commonItems, setCommonItems] = useState<string[]>([]);
  const stateRef = useRef(state);
  const commonItemsRef = useRef<string[]>([]);
  const revision = useRef(0);
  const hasLoaded = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  /** Bumps when a Common save attempt finishes, so an older reload cannot wipe the star. */
  const commonEpoch = useRef(0);
  const commonSave = useRef<{ pending: string[] | null; running: boolean; good: string[] }>({
    pending: null,
    running: false,
    good: [],
  });
  stateRef.current = state;

  const applyCommonItems = useCallback((codes: string[]) => {
    commonItemsRef.current = codes;
    setCommonItems(codes);
  }, []);

  const flushCommon = useCallback(async () => {
    const job = commonSave.current;
    if (job.running) return;
    job.running = true;
    try {
      while (job.pending) {
        const payload = job.pending;
        job.pending = null;
        let saved: Awaited<ReturnType<typeof saveCommonItems>>;
        try {
          saved = await saveCommonItems(payload);
        } catch (error) {
          saved = { ok: false, error: error instanceof Error ? error.message : "Could not update Common" };
        }
        commonEpoch.current += 1;
        if (saved.ok) {
          job.good = payload;
          if (!job.pending) {
            setPersistError((current) => (current?.startsWith("Could not update Common.") ? null : current));
          }
          continue;
        }
        if (job.pending) continue;
        applyCommonItems(job.good);
        const message = `Could not update Common. ${saved.error}`;
        setPersistError(message);
        toast.error(message);
        break;
      }
    } finally {
      job.running = false;
      if (job.pending) void flushCommon();
    }
  }, [applyCommonItems]);

  // 首次打开、realtime、回到页面，都重新调用 loadRemoteState。分页只写在那一个函数里。
  const refresh = useCallback(async () => {
    const token = ++revision.current;
    const epochAtStart = commonEpoch.current;
    let result: Awaited<ReturnType<typeof loadRemoteState>>;
    try {
      result = await loadRemoteState();
    } catch (error) {
      result = { ok: false, error: error instanceof Error ? error.message : "Could not read shared inventory." };
    }
    if (token !== revision.current) return;
    if (!result.ok) {
      if (hasLoaded.current) setPersistError(`Could not refresh shared inventory. The page still shows the last copy. ${result.error}`);
      else setLoadError(result.error);
      setReady(true);
      return;
    }
    hasLoaded.current = true;
    const job = commonSave.current;
    const keepLocalCommon = epochAtStart !== commonEpoch.current || job.running || job.pending !== null;
    if (keepLocalCommon) {
      result.state = { ...result.state, commonItems: commonItemsRef.current };
    } else {
      job.good = result.state.commonItems;
      applyCommonItems(result.state.commonItems);
    }
    stateRef.current = result.state;
    setState(result.state);
    setLoadError(null);
    if (!keepLocalCommon) setPersistError(null);
    setReady(true);
  }, [applyCommonItems]);

  const commit = useCallback(
    (next: InventoryState) => {
      stateRef.current = next;
      setState(next);
      setPersistError(null);
      void refresh();
    },
    [refresh],
  );

  useEffect(() => {
    void refresh();
    const schedule = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        void refresh();
      }, 200);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") schedule();
    };
    window.addEventListener("focus", schedule);
    document.addEventListener("visibilitychange", onVisible);
    const channel = supabase.channel("coolzone-inventory");
    for (const table of REALTIME_TABLES) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, schedule);
    }
    channel.subscribe();
    return () => {
      window.removeEventListener("focus", schedule);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearTimeout(timer.current);
      void supabase.removeChannel(channel);
    };
  }, [refresh]);

  const value = useMemo<InventoryContextValue>(() => {
    const viewState: InventoryState = { ...state, commonItems };
    return {
      ready,
      loadError,
      state: viewState,
      persistError,
      reload: () => refresh(),
      postMovement: async (draft) => {
        const result = postMovement(stateRef.current, draft, { id: createId(), at: new Date().toISOString() });
        if (!result.ok) return result;
        const locationCode = result.movement.locationCode;
        if (draft.stocktake && (typeof draft.countedQuantity !== "number" || !locationCode)) {
          return { ok: false, errors: { form: "A stocktake needs a cell and a counted quantity." } };
        }
        const saved = await insertMovement(result.movement);
        if (!saved.ok) {
          const errors = movementRemoteError(saved.error);
          setPersistError(errors.quantity ?? errors.supplierCode ?? errors.form ?? saved.error);
          return { ok: false, errors };
        }
        if (saved.movement.locationCode && saved.movement.placementMode !== "none") notifyLocationRefresh();
        const current = stateRef.current;
        commit({
          ...current,
          lastOperator: saved.movement.operator,
          movements: [...current.movements.filter((item) => item.id !== saved.movement.id), saved.movement],
        });
        return { ok: true, movement: saved.movement };
      },
      saveMovementText: async (id, draft) => {
        const current = stateRef.current;
        const existing = current.movements.find((movement) => movement.id === id);
        if (!existing) return { ok: false, errors: { form: "That movement is no longer in the list." } };
        const result = validateMovementCorrection(current, existing, draft);
        if (!result.ok) return result;
        if (!result.value.quantityChanged) {
          const saved = await updateMovementText(id, result.value);
          if (!saved.ok) return { ok: false, errors: { form: saved.error } };
          const movements = stateRef.current.movements.map((movement) =>
            movement.id === saved.movement.id ? saved.movement : movement,
          );
          commit({ ...stateRef.current, movements });
          return { ok: true, movement: saved.movement };
        }
        const saved = await correctMovementQuantity(id, result.value);
        if (!saved.ok) {
          const remote = movementRemoteError(saved.error);
          return {
            ok: false,
            errors: {
              form: remote.form,
              quantity: remote.quantity,
              notes: remote.notes,
              operator: remote.operator,
              jobNumber: remote.jobNumber,
              recipient: remote.recipient,
              reference: remote.reference,
            },
          };
        }
        const movements = applyMovementQuantityCorrection(stateRef.current.movements, existing, saved.movement);
        commit({ ...stateRef.current, movements });
        if (movementAdjustsCell(saved.movement)) notifyLocationRefresh();
        return { ok: true, movement: saved.movement };
      },
      saveMaterial: async (draft, offers, id) => {
        const materialId = id ?? createId();
        const result = saveMaterial(stateRef.current, draft, { id: materialId, now: new Date().toISOString() });
        if (!result.ok) return result;
        const existed = stateRef.current.materials.some((material) => material.id === materialId);
        const saved = existed ? await updateMaterial(result.material) : await insertMaterial(result.material);
        if (!saved.ok) {
          if (saved.error === "SKU already exists.") return { ok: false, errors: { sku: saved.error } };
          return { ok: false, errors: { form: saved.error } };
        }
        const previous = stateRef.current.supplierProducts.filter((offer) => offer.materialId === saved.material.id);
        const now = new Date().toISOString();
        const nextOffers: SupplierProduct[] = offers.map((offer) => ({
          id: offer.id ?? createId(),
          materialId: saved.material.id,
          supplierId: offer.supplierId,
          supplierCode: offer.supplierCode,
          supplierProductName: offer.supplierProductName,
          priceExGst: offer.priceExGst,
          currency: "AUD",
          notes: offer.notes,
          updatedAt: now,
        }));
        const offersSaved = await replaceMaterialOffers(saved.material.id, nextOffers, previous);
        const needsRestock = stateRef.current.restockLogs.some(
          (row) => row.materialId === saved.material.id && row.restockedAt == null,
        );
        const savedMaterial = { ...saved.material, needsRestock };
        const materials = existed
          ? stateRef.current.materials.map((material) => (material.id === savedMaterial.id ? savedMaterial : material))
          : [...stateRef.current.materials, savedMaterial];
        const supplierProducts = [
          ...stateRef.current.supplierProducts.filter((offer) => offer.materialId !== saved.material.id),
          ...(offersSaved.ok ? nextOffers : previous),
        ];
        commit({ ...stateRef.current, materials, supplierProducts });
        if (!offersSaved.ok) {
          return { ok: false, errors: { offers: `The material was saved, but the offers were not finished. ${offersSaved.error}` }, materialId: saved.material.id };
        }
        return { ok: true, material: saved.material };
      },
      removeMaterial: async (id) => {
        const result = removeMaterial(stateRef.current, id);
        if (!result.ok) return result;
        const offers = stateRef.current.supplierProducts.filter((offer) => offer.materialId === id);
        if (offers.length > 0) {
          const cleared = await replaceMaterialOffers(id, [], offers);
          if (!cleared.ok) return { ok: false, error: cleared.error };
        }
        const saved = await deleteMaterial(id);
        if (!saved.ok) return { ok: false, error: saved.error };
        commit({
          ...result.state,
          supplierProducts: stateRef.current.supplierProducts.filter((offer) => offer.materialId !== id),
        });
        return { ok: true };
      },
      saveCategory: async (draft, id) => {
        const categoryId = id ?? createId();
        const result = validateCategory(stateRef.current.categories, draft, id);
        if (!result.ok) return result;
        const existing = stateRef.current.categories.find((category) => category.id === categoryId);
        const category: Category = {
          id: categoryId,
          nameZh: result.value.nameZh,
          nameEn: result.value.nameEn,
          parentId: result.value.parentId,
          sortOrder: result.value.sortOrder,
          createdAt: existing?.createdAt ?? new Date().toISOString(),
        };
        const saved = existing ? await updateCategory(category) : await insertCategory(category);
        if (!saved.ok) return { ok: false, errors: { form: saved.error } };
        const categories = existing
          ? stateRef.current.categories.map((item) => (item.id === saved.category.id ? saved.category : item))
          : [...stateRef.current.categories, saved.category];
        commit({ ...stateRef.current, categories });
        return { ok: true, category: saved.category };
      },
      removeCategory: async (id) => {
        const error = categoryDeleteError(stateRef.current.categories, stateRef.current.materials, id);
        if (error) return { ok: false, error };
        const saved = await deleteCategory(id);
        if (!saved.ok) return saved;
        commit({ ...stateRef.current, categories: stateRef.current.categories.filter((category) => category.id !== id) });
        return { ok: true };
      },
      saveSupplier: async (draft, id) => {
        const supplierId = id ?? createId();
        const result = validateSupplier(stateRef.current.suppliers, draft, id);
        if (!result.ok) return result;
        const existing = stateRef.current.suppliers.find((supplier) => supplier.id === supplierId);
        const supplier: Supplier = {
          id: supplierId,
          ...result.value,
          updatedAt: new Date().toISOString(),
        };
        const saved = existing ? await updateSupplier(supplier) : await insertSupplier(supplier);
        if (!saved.ok) return { ok: false, errors: { form: saved.error } };
        const suppliers = existing
          ? stateRef.current.suppliers.map((item) => (item.id === saved.supplier.id ? saved.supplier : item))
          : [...stateRef.current.suppliers, saved.supplier];
        commit({ ...stateRef.current, suppliers });
        return { ok: true, supplier: saved.supplier };
      },
      removeSupplier: async (id) => {
        const error = supplierDeleteError(
          stateRef.current.suppliers,
          stateRef.current.supplierProducts,
          stateRef.current.movements,
          id,
        );
        if (error) return { ok: false, error };
        const saved = await deleteSupplier(id);
        if (!saved.ok) return saved;
        commit({ ...stateRef.current, suppliers: stateRef.current.suppliers.filter((supplier) => supplier.id !== id) });
        return { ok: true };
      },
      saveEmployee: async (name, id) => {
        const result = validateEmployeeName(stateRef.current.employees, name, id);
        if (!result.ok) return result;
        if (id) {
          const existing = stateRef.current.employees.find((employee) => employee.id === id);
          if (!existing) return { ok: false, errors: { form: "That employee could not be found." } };
          const saved = await updateEmployee({ ...existing, name: result.name });
          if (!saved.ok) return { ok: false, errors: { form: saved.error } };
          const employees = stateRef.current.employees.map((employee) =>
            employee.id === saved.employee.id ? saved.employee : employee,
          );
          commit({ ...stateRef.current, employees });
          return { ok: true, employee: saved.employee };
        }
        const sortOrder = stateRef.current.employees.reduce((max, employee) => Math.max(max, employee.sortOrder), 0) + 1;
        const saved = await insertEmployee({
          id: createId(),
          name: result.name,
          active: true,
          sortOrder,
          createdAt: new Date().toISOString(),
        });
        if (!saved.ok) return { ok: false, errors: { form: saved.error } };
        commit({ ...stateRef.current, employees: [...stateRef.current.employees, saved.employee] });
        return { ok: true, employee: saved.employee };
      },
      setEmployeeActive: async (id, active) => {
        const existing = stateRef.current.employees.find((employee) => employee.id === id);
        if (!existing) return { ok: false, error: "That employee could not be found." };
        if (existing.active === active) return { ok: true, employee: existing };
        const saved = await updateEmployee({ ...existing, active });
        if (!saved.ok) return { ok: false, error: saved.error };
        const employees = stateRef.current.employees.map((employee) =>
          employee.id === saved.employee.id ? saved.employee : employee,
        );
        commit({ ...stateRef.current, employees });
        return { ok: true, employee: saved.employee };
      },
      setNeedsRestock: async (materialId, flagged) => {
        const existing = stateRef.current.materials.find((item) => item.id === materialId);
        if (!existing) return { ok: false, error: "That product could not be found." };
        if (existing.needsRestock === flagged) return { ok: true };
        if (flagged) {
          const result = await flagNeedsRestock(materialId);
          if (!result.ok) {
            toast.error(result.error);
            return result;
          }
          const current = stateRef.current;
          const next = {
            ...current,
            materials: current.materials.map((item) => (item.id === materialId ? { ...item, needsRestock: true } : item)),
            restockLogs: [result.log, ...current.restockLogs.filter((row) => row.id !== result.log.id)],
          };
          stateRef.current = next;
          setState(next);
          return { ok: true };
        }
        const result = await clearNeedsRestock(materialId);
        if (!result.ok) {
          toast.error(result.error);
          return result;
        }
        const current = stateRef.current;
        const next = {
          ...current,
          materials: current.materials.map((item) => (item.id === materialId ? { ...item, needsRestock: false } : item)),
          restockLogs: current.restockLogs.filter((row) => !(row.materialId === materialId && !row.restockedAt)),
        };
        stateRef.current = next;
        setState(next);
        return { ok: true };
      },
      markRestocked: async (materialId) => {
        const result = await markRestocked(materialId);
        if (!result.ok) {
          toast.error(result.error);
          return result;
        }
        const current = stateRef.current;
        const materials = current.materials.map((item) => (item.id === materialId ? { ...item, needsRestock: false } : item));
        const restockLogs = [result.log, ...current.restockLogs.filter((row) => row.id !== result.log.id)];
        const next = { ...current, materials, restockLogs };
        stateRef.current = next;
        setState(next);
        return { ok: true };
      },
      setCommonItem: (czCode, starred) => {
        const code = czCode.trim();
        if (!code) return;
        const previous = commonItemsRef.current;
        const has = previous.includes(code);
        const next = starred ? (has ? previous : [...previous, code]) : previous.filter((item) => item !== code);
        if (sameCodes(previous, next)) return;
        applyCommonItems(next);
        commonSave.current.pending = next;
        void flushCommon();
      },
    };
  }, [applyCommonItems, commit, commonItems, flushCommon, loadError, persistError, ready, refresh, state]);

  return <InventoryContext.Provider value={value}>{children}</InventoryContext.Provider>;
}

export function useInventory(): InventoryContextValue {
  const context = useContext(InventoryContext);
  if (!context) throw new Error("Inventory is not ready yet.");
  return context;
}
