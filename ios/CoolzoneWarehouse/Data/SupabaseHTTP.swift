import Foundation

protocol WarehouseSource: AnyObject {
  func load() async throws -> Snapshot
  func insertMovement(_ movement: Movement) async throws
  func insertPoReceipt(_ receipt: PoReceipt) async throws
  func insertTool(_ checkout: ToolCheckout) async throws
  func markToolReturned(id: String, at: String) async throws
  func insertService(_ receipt: ServicePartReceipt) async throws
  func patchOrder(id: String, status: OrderStatus, confirmedAt: String?, lastChasedAt: String?, chaseCount: Int?) async throws
}

struct SupabaseConfig: Equatable {
  var url: URL
  var anonKey: String

  static let production = SupabaseConfig(
    url: URL(string: "https://vpsemuqatdafmezsawbe.supabase.co")!,
    anonKey: "sb_publishable_Ap_wHtBZhs75rdcTZEVEsA_JnlQ-Isl"
  )
}

typealias HTTPTransport = (URLRequest) async throws -> (Data, HTTPURLResponse)

@MainActor
final class SupabaseHTTP: WarehouseSource {
  let config: SupabaseConfig
  var transport: HTTPTransport

  init(config: SupabaseConfig, transport: HTTPTransport? = nil) {
    self.config = config
    self.transport = transport ?? SupabaseHTTP.urlSessionTransport
  }

  func load() async throws -> Snapshot {
    async let categories = fetchAll("categories", select: "id,name_zh,name_en,parent_id,sort_order", order: "sort_order.asc,id.asc")
    async let materials = fetchAll("materials", select: "id,sku,cz_code,name_zh,name_en,category_id,unit,min_stock,active", order: "sku.asc,id.asc")
    async let suppliers = fetchAll("suppliers", select: "id,name", order: "name.asc")
    async let offers = fetchAll("supplier_products", select: "id,material_id,supplier_id,supplier_code,price_ex_gst", order: "id.asc")
    async let movements = fetchAll("stock_movements", select: "id,at,type,material_id,quantity,before_qty,after_qty,operator,job_number,recipient,supplier_id,supplier_code,unit_price_ex_gst,reference,notes,location_code,po_number", order: "at.asc,id.asc")
    async let employees = fetchAll("employees", select: "id,name,active,sort_order", order: "sort_order.asc,name.asc")
    async let settings = fetchAll("app_settings", select: "setting_key,setting_value", order: "setting_key.asc")
    async let cells = fetchAll("storage_locations", select: "code,zone,bay,col,level,sort,notes", order: "sort.asc,code.asc")
    async let placements = fetchAll("material_locations", select: "id,material_id,location_code,quantity", order: "location_code.asc")
    async let orders = fetchAll("supplier_orders", select: "id,po_number,supplier_id,job,site_address,items,required_delivery_at,reply_by,status,confirmed_at,last_chased_at,chase_count,notes,created_by", order: "reply_by.asc")
    async let receipts = fetchAll("po_receipts", select: "id,po_number,supplier_id,job_number,site_address,received_on,ordered_by,operator,items,slip_note,location,created_at", order: "received_on.desc")
    async let tools = fetchAll("tool_checkouts", select: "id,tool_name,employee_id,checked_out_at,job,returned_at,note,operator", order: "checked_out_at.desc")
    async let serviceHeaders = fetchAll("service_part_receipts", select: "id,po_number,manufacturer,received_at,job,received_by,notes,created_at", order: "received_at.desc")
    async let serviceLines = fetchAll("service_part_lines", select: "id,receipt_id,part_name,part_number,qty", order: "id.asc")

    let settingRows = try await settings
    let last = settingRows.first { JSONRows.string($0, "setting_key") == "last_operator" }
    let common = settingRows.first { JSONRows.string($0, "setting_key") == "common_items" }
    let lineRows = try await serviceLines
    var linesByReceipt: [String: [ServicePartLine]] = [:]
    for row in lineRows {
      let receiptId = JSONRows.string(row, "receipt_id")
      linesByReceipt[receiptId, default: []].append(ServicePartLine(
        id: JSONRows.string(row, "id"),
        partName: JSONRows.string(row, "part_name"),
        partNumber: JSONRows.string(row, "part_number"),
        quantity: JSONRows.int(row, "qty")
      ))
    }
    return Snapshot(
      categories: try await categories.map(mapCategory),
      materials: try await materials.map(mapMaterial),
      suppliers: try await suppliers.map { Supplier(id: JSONRows.string($0, "id"), name: JSONRows.string($0, "name")) },
      offers: try await offers.map(mapOffer),
      movements: try await movements.compactMap(mapMovement),
      employees: try await employees.map(mapEmployee),
      lastOperator: last.map { JSONRows.string($0, "setting_value") } ?? "",
      commonItems: parseCommonItems(common?["setting_value"]),
      cells: try await cells.map(mapCell),
      placements: try await placements.map(mapPlacement),
      orders: try await orders.compactMap(mapOrder),
      poReceipts: try await receipts.map(mapPo),
      toolCheckouts: try await tools.map(mapTool),
      serviceReceipts: try await serviceHeaders.map { mapService($0, lines: linesByReceipt) }
    )
  }

  func insertMovement(_ movement: Movement) async throws {
    let row = SupabasePayload.movementRow(movement)
    assertSafeMovement(row)
    _ = try await send(table: "stock_movements", method: "POST", body: row, filter: nil)
  }

  func insertPoReceipt(_ receipt: PoReceipt) async throws {
    _ = try await send(table: "po_receipts", method: "POST", body: SupabasePayload.poReceiptRow(receipt), filter: nil)
  }

  func insertTool(_ checkout: ToolCheckout) async throws {
    _ = try await send(table: "tool_checkouts", method: "POST", body: SupabasePayload.toolRow(checkout), filter: nil)
  }

  func markToolReturned(id: String, at: String) async throws {
    _ = try await send(table: "tool_checkouts", method: "PATCH", body: SupabasePayload.toolReturnRow(at: at), filter: "id=eq.\(id)")
  }

  func insertService(_ receipt: ServicePartReceipt) async throws {
    _ = try await send(table: "service_part_receipts", method: "POST", body: SupabasePayload.serviceHeader(receipt), filter: nil)
    for line in receipt.lines {
      _ = try await send(table: "service_part_lines", method: "POST", body: SupabasePayload.serviceLine(line, receiptId: receipt.id), filter: nil)
    }
  }

  func patchOrder(id: String, status: OrderStatus, confirmedAt: String?, lastChasedAt: String?, chaseCount: Int?) async throws {
    let row = SupabasePayload.orderStatusRow(
      status: status,
      confirmedAt: confirmedAt,
      lastChasedAt: lastChasedAt,
      chaseCount: chaseCount,
      updatedAt: WarehouseRules.isoString(Date())
    )
    _ = try await send(table: "supplier_orders", method: "PATCH", body: row, filter: "id=eq.\(id)")
  }

  private func assertSafeMovement(_ row: [String: Any]) {
    precondition(row["supplier_id"] == nil && row["supplier_code"] == nil && row["unit_price_ex_gst"] == nil)
    precondition(row["location_code"] == nil)
    precondition(row["placement_mode"] as? String == "none")
  }

  private func fetchAll(_ table: String, select: String, order: String) async throws -> [[String: Any]] {
    var rows: [[String: Any]] = []
    var offset = 0
    let page = 1000
    while offset < 100_000 {
      let data = try await send(
        table: table,
        method: "GET",
        body: nil,
        filter: nil,
        query: [URLQueryItem(name: "select", value: select), URLQueryItem(name: "order", value: order)],
        range: "\(offset)-\(offset + page - 1)"
      )
      let batch = try JSONRows.objects(from: data)
      rows.append(contentsOf: batch)
      if batch.count < page { break }
      offset += page
    }
    return rows
  }

  @discardableResult
  private func send(
    table: String,
    method: String,
    body: [String: Any]?,
    filter: String?,
    query: [URLQueryItem] = [],
    range: String? = nil
  ) async throws -> Data {
    guard var components = URLComponents(url: config.url, resolvingAgainstBaseURL: false) else {
      throw WarehouseError.unreadable("The Supabase address is not valid.")
    }
    components.path = "/rest/v1/\(table)"
    var items = query
    if let filter {
      let parts = filter.split(separator: "=", maxSplits: 1).map(String.init)
      if parts.count == 2 { items.append(URLQueryItem(name: parts[0], value: parts[1])) }
    }
    if !items.isEmpty { components.queryItems = items }
    guard let url = components.url else { throw WarehouseError.unreadable("The request could not be built.") }
    try SupabaseGuard.check(url: url)
    var request = URLRequest(url: url)
    request.httpMethod = method
    request.setValue(config.anonKey, forHTTPHeaderField: "apikey")
    request.setValue("Bearer \(config.anonKey)", forHTTPHeaderField: "Authorization")
    request.setValue("application/json", forHTTPHeaderField: "Accept")
    request.setValue("return=minimal", forHTTPHeaderField: "Prefer")
    if let range { request.setValue(range, forHTTPHeaderField: "Range") }
    if let body {
      request.setValue("application/json", forHTTPHeaderField: "Content-Type")
      request.httpBody = try JSONSerialization.data(withJSONObject: body)
    }
    let (data, response) = try await transport(request)
    if response.statusCode == 416 { return Data("[]".utf8) }
    guard (200..<300).contains(response.statusCode) else {
      let message = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])
        .flatMap { JSONRows.string($0, "message") } ?? ""
      throw WarehouseError.http(response.statusCode, message)
    }
    return data
  }

  private static let urlSessionTransport: HTTPTransport = { request in
    let (data, response) = try await URLSession.shared.data(for: request)
    guard let http = response as? HTTPURLResponse else {
      throw WarehouseError.unreadable("The response was not HTTP.")
    }
    return (data, http)
  }
}

private func mapCategory(_ row: [String: Any]) -> Category {
  Category(
    id: JSONRows.string(row, "id"),
    nameZh: JSONRows.string(row, "name_zh"),
    nameEn: JSONRows.string(row, "name_en"),
    parentId: JSONRows.optionalString(row, "parent_id"),
    sortOrder: JSONRows.int(row, "sort_order")
  )
}

private func mapMaterial(_ row: [String: Any]) -> Material {
  Material(
    id: JSONRows.string(row, "id"),
    sku: JSONRows.string(row, "sku"),
    czCode: JSONRows.string(row, "cz_code"),
    nameEn: JSONRows.string(row, "name_en"),
    nameZh: JSONRows.string(row, "name_zh"),
    categoryId: JSONRows.string(row, "category_id"),
    unit: JSONRows.string(row, "unit"),
    minStock: JSONRows.double(row, "min_stock"),
    active: JSONRows.bool(row, "active")
  )
}

private func mapOffer(_ row: [String: Any]) -> SupplierOffer {
  SupplierOffer(
    id: JSONRows.string(row, "id"),
    materialId: JSONRows.string(row, "material_id"),
    supplierId: JSONRows.string(row, "supplier_id"),
    supplierCode: JSONRows.string(row, "supplier_code"),
    priceExGst: JSONRows.double(row, "price_ex_gst")
  )
}

private func mapMovement(_ row: [String: Any]) -> Movement? {
  guard let type = MovementType(rawValue: JSONRows.string(row, "type")) else { return nil }
  let price = row["unit_price_ex_gst"]
  let unitPrice: Double? = (price is NSNull || price == nil) ? nil : JSONRows.double(row, "unit_price_ex_gst")
  return Movement(
    id: JSONRows.string(row, "id"),
    at: JSONRows.string(row, "at"),
    type: type,
    materialId: JSONRows.string(row, "material_id"),
    quantity: JSONRows.double(row, "quantity"),
    beforeQty: JSONRows.double(row, "before_qty"),
    afterQty: JSONRows.double(row, "after_qty"),
    operatorName: JSONRows.string(row, "operator"),
    jobNumber: JSONRows.string(row, "job_number"),
    recipient: JSONRows.string(row, "recipient"),
    supplierId: JSONRows.string(row, "supplier_id"),
    supplierCode: JSONRows.string(row, "supplier_code"),
    unitPriceExGst: unitPrice,
    reference: JSONRows.string(row, "reference"),
    notes: JSONRows.string(row, "notes"),
    locationCode: JSONRows.string(row, "location_code"),
    poNumber: JSONRows.string(row, "po_number")
  )
}

private func mapEmployee(_ row: [String: Any]) -> Employee {
  Employee(
    id: JSONRows.string(row, "id"),
    name: JSONRows.string(row, "name"),
    active: JSONRows.bool(row, "active"),
    sortOrder: JSONRows.int(row, "sort_order")
  )
}

private func mapCell(_ row: [String: Any]) -> StorageCell {
  StorageCell(
    code: JSONRows.string(row, "code"),
    zone: JSONRows.string(row, "zone"),
    bay: JSONRows.string(row, "bay"),
    column: JSONRows.optionalInt(row, "col"),
    level: JSONRows.int(row, "level"),
    sort: JSONRows.int(row, "sort"),
    notes: JSONRows.string(row, "notes")
  )
}

private func mapPlacement(_ row: [String: Any]) -> Placement {
  Placement(
    id: JSONRows.string(row, "id"),
    materialId: JSONRows.string(row, "material_id"),
    locationCode: JSONRows.string(row, "location_code"),
    quantity: JSONRows.double(row, "quantity")
  )
}

private func mapOrder(_ row: [String: Any]) -> SupplierOrder? {
  guard let status = OrderStatus(rawValue: JSONRows.string(row, "status")) else { return nil }
  return SupplierOrder(
    id: JSONRows.string(row, "id"),
    poNumber: JSONRows.string(row, "po_number"),
    supplierId: JSONRows.string(row, "supplier_id"),
    job: JSONRows.string(row, "job"),
    siteAddress: JSONRows.string(row, "site_address"),
    items: JSONRows.string(row, "items"),
    requiredDeliveryAt: JSONRows.string(row, "required_delivery_at"),
    replyBy: JSONRows.string(row, "reply_by"),
    status: status,
    confirmedAt: JSONRows.string(row, "confirmed_at"),
    lastChasedAt: JSONRows.string(row, "last_chased_at"),
    chaseCount: JSONRows.int(row, "chase_count"),
    notes: JSONRows.string(row, "notes"),
    createdBy: JSONRows.string(row, "created_by")
  )
}

private func mapPo(_ row: [String: Any]) -> PoReceipt {
  PoReceipt(
    id: JSONRows.string(row, "id"),
    poNumber: JSONRows.string(row, "po_number"),
    supplierId: JSONRows.string(row, "supplier_id"),
    jobNumber: JSONRows.string(row, "job_number"),
    siteAddress: JSONRows.string(row, "site_address"),
    receivedOn: JSONRows.string(row, "received_on"),
    orderedBy: JSONRows.string(row, "ordered_by"),
    operatorName: JSONRows.string(row, "operator"),
    items: JSONRows.string(row, "items"),
    slipNote: JSONRows.string(row, "slip_note"),
    location: JSONRows.string(row, "location"),
    createdAt: JSONRows.string(row, "created_at")
  )
}

private func mapTool(_ row: [String: Any]) -> ToolCheckout {
  ToolCheckout(
    id: JSONRows.string(row, "id"),
    toolName: JSONRows.string(row, "tool_name"),
    employeeId: JSONRows.string(row, "employee_id"),
    checkedOutAt: JSONRows.string(row, "checked_out_at"),
    job: JSONRows.string(row, "job"),
    returnedAt: JSONRows.string(row, "returned_at"),
    note: JSONRows.string(row, "note"),
    operatorName: JSONRows.string(row, "operator")
  )
}

private func mapService(_ row: [String: Any], lines: [String: [ServicePartLine]]) -> ServicePartReceipt {
  let id = JSONRows.string(row, "id")
  return ServicePartReceipt(
    id: id,
    poNumber: JSONRows.string(row, "po_number"),
    manufacturer: JSONRows.string(row, "manufacturer"),
    receivedAt: JSONRows.string(row, "received_at"),
    job: JSONRows.string(row, "job"),
    receivedBy: JSONRows.string(row, "received_by"),
    notes: JSONRows.string(row, "notes"),
    createdAt: JSONRows.string(row, "created_at"),
    lines: lines[id] ?? []
  )
}

private func parseCommonItems(_ value: Any?) -> [String] {
  let raw: Any?
  if let text = value as? String, let data = text.data(using: .utf8) {
    raw = try? JSONSerialization.jsonObject(with: data)
  } else {
    raw = value
  }
  guard let list = raw as? [Any] else { return [] }
  var seen = Set<String>()
  var codes: [String] = []
  for item in list {
    guard let code = (item as? String)?.trimmingCharacters(in: .whitespacesAndNewlines), !code.isEmpty, !seen.contains(code) else { continue }
    seen.insert(code)
    codes.append(code)
  }
  return codes
}
