import SwiftUI

struct ProductRow: View {
  @Environment(WarehouseSession.self) private var session
  var material: Material

  var body: some View {
    HStack(alignment: .top, spacing: 12) {
      VStack(alignment: .leading, spacing: 4) {
        Text(material.title)
          .font(.body.weight(.semibold))
          .foregroundStyle(Theme.ink)
          .lineLimit(2)
          .multilineTextAlignment(.leading)
        Text(material.sku)
          .font(.subheadline)
          .foregroundStyle(Theme.secondary)
        if let price = priceText {
          Text(price)
            .font(.subheadline)
            .foregroundStyle(Theme.ink)
          Text(incText)
            .font(.caption)
            .foregroundStyle(Theme.secondary)
        }
      }
      Spacer(minLength: 8)
      Text(onHandText)
        .font(.body.weight(.semibold))
        .foregroundStyle(Theme.ink)
        .multilineTextAlignment(.trailing)
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
    .contentShape(Rectangle())
  }

  private var onHandText: String {
    let unit = WarehouseRules.unitInfo(material.unit).label
    return "\(WarehouseRules.formatQty(WarehouseRules.onHand(session.snapshot, materialId: material.id))) \(unit)"
  }

  private var lowest: Double? {
    session.offers(for: material.id).map(\.priceExGst).min()
  }

  private var priceText: String? {
    lowest.map { "\(WarehouseRules.formatMoney($0)) ex GST" }
  }

  private var incText: String {
    guard let lowest else { return "" }
    return "\(WarehouseRules.formatMoney(WarehouseRules.incGst(lowest))) inc GST"
  }
}

struct ProductsView: View {
  @Environment(WarehouseSession.self) private var session
  @State private var query = ""
  @State private var categoryId: String?

  var body: some View {
    let categories = session.snapshot.categories.filter { $0.parentId == nil }.sorted { $0.sortOrder < $1.sortOrder }
    let rows = WarehouseRules.filteredMaterials(session.snapshot, query: query, categoryId: categoryId)
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        PageTitle(text: "Products")
        SearchBox(text: $query, prompt: "Search name or CZ code")
        ScrollView(.horizontal, showsIndicators: false) {
          HStack(spacing: 8) {
            categoryChip("All", id: nil)
            ForEach(categories) { category in
              categoryChip(category.title, id: category.id)
            }
          }
        }
        if case .failed(let message) = session.phase {
          ErrorLine(text: message)
        } else if rows.isEmpty {
          Text(session.phase == .loading ? "Loading the catalogue…" : "No materials match.")
            .foregroundStyle(Theme.secondary)
        } else {
          VStack(spacing: 0) {
            ForEach(rows) { material in
              NavigationLink(value: AppRoute.product(material.id)) {
                ProductRow(material: material)
              }
              .buttonStyle(.plain)
              if material.id != rows.last?.id { Divider().padding(.leading, 16) }
            }
          }
          .background(.white)
          .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
      }
      .padding(20)
    }
    .background(Theme.canvas)
    .accessibilityIdentifier("screen-products")
  }

  private func categoryChip(_ title: String, id: String?) -> some View {
    let selected = categoryId == id
    return Button(title) { categoryId = id }
      .buttonStyle(.plain)
      .font(.subheadline.weight(.semibold))
      .padding(.horizontal, 12)
      .frame(minHeight: 36)
      .foregroundStyle(selected ? Color.white : Theme.ink)
      .background(selected ? Theme.accent : Color.white)
      .clipShape(Capsule())
  }
}

struct ProductDetailView: View {
  @Environment(WarehouseSession.self) private var session
  var materialId: String
  @State private var movement: MovementType?

  var body: some View {
    let material = session.material(materialId)
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        if let material {
          Text(material.title)
            .font(.system(size: 28, weight: .bold))
            .foregroundStyle(Theme.ink)
          Text(material.sku)
            .font(.subheadline)
            .foregroundStyle(Theme.secondary)
          Card {
            VStack(alignment: .leading, spacing: 8) {
              Text("On hand")
                .font(.subheadline)
                .foregroundStyle(Theme.secondary)
              Text("\(WarehouseRules.formatQty(WarehouseRules.onHand(session.snapshot, materialId: material.id))) \(WarehouseRules.unitInfo(material.unit).label)")
                .font(.system(size: 32, weight: .bold))
              if material.minStock > 0 {
                Pill(text: "Minimum \(WarehouseRules.formatQty(material.minStock))")
              }
            }
          }
          Card {
            VStack(alignment: .leading, spacing: 8) {
              Text("Locations")
                .font(.headline)
              let places = session.placements(for: material.id)
              if places.isEmpty {
                Text("No shelf location.")
                  .foregroundStyle(Theme.secondary)
              }
              ForEach(places) { place in
                Text("\(place.locationCode) · \(WarehouseRules.formatQty(place.quantity))")
              }
            }
          }
          let offers = session.offers(for: material.id)
          if !offers.isEmpty {
            Card {
              VStack(alignment: .leading, spacing: 8) {
                Text("Suppliers")
                  .font(.headline)
                ForEach(offers) { offer in
                  VStack(alignment: .leading, spacing: 2) {
                    Text(session.supplierName(offer.supplierId))
                      .font(.subheadline.weight(.semibold))
                    Text("\(offer.supplierCode) · \(WarehouseRules.formatMoney(offer.priceExGst)) ex GST")
                      .font(.subheadline)
                      .foregroundStyle(Theme.secondary)
                    Text("\(WarehouseRules.formatMoney(WarehouseRules.incGst(offer.priceExGst))) inc GST")
                      .font(.caption)
                      .foregroundStyle(Theme.secondary)
                  }
                }
              }
            }
          }
          HStack(spacing: 8) {
            ForEach(MovementType.allCases) { type in
              Button(type.label) { movement = type }
                .font(.subheadline.weight(.semibold))
                .frame(maxWidth: .infinity, minHeight: 44)
                .background(Theme.accent.opacity(0.12))
                .foregroundStyle(Theme.accent)
                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            }
          }
        } else {
          Text("That material is not in the list.")
        }
      }
      .padding(20)
    }
    .background(Theme.canvas)
    .navigationTitle("Item")
    .navigationBarTitleDisplayMode(.inline)
    .sheet(item: $movement) { type in
      NavigationStack {
        StockForm(lockedMaterialId: materialId, initialType: type)
          .toolbar {
            ToolbarItem(placement: .cancellationAction) {
              Button("Close") { movement = nil }
            }
          }
      }
    }
    .accessibilityIdentifier("screen-detail")
  }
}

struct StockForm: View {
  @Environment(WarehouseSession.self) private var session
  var lockedMaterialId: String?
  var initialType: MovementType
  @State private var type: MovementType
  @State private var materialId = ""
  @State private var query = ""
  @State private var quantity = ""
  @State private var operatorName = ""
  @State private var jobNumber = ""
  @State private var recipient = ""
  @State private var reference = ""
  @State private var notes = ""
  @State private var formError: String?
  @State private var prepared = false

  init(lockedMaterialId: String?, initialType: MovementType) {
    self.lockedMaterialId = lockedMaterialId
    self.initialType = initialType
    _type = State(initialValue: initialType)
    _materialId = State(initialValue: lockedMaterialId ?? "")
  }

  var body: some View {
    let matches = WarehouseRules.filteredMaterials(session.snapshot, query: query, categoryId: nil).prefix(8)
    let material = session.material(materialId)
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        PageTitle(text: type.label)
        Picker("Type", selection: $type) {
          ForEach(MovementType.allCases) { item in
            Text(item.label).tag(item)
          }
        }
        .pickerStyle(.segmented)
        if lockedMaterialId == nil {
          SearchBox(text: $query, prompt: "Search a material")
          if material == nil {
            VStack(spacing: 0) {
              ForEach(Array(matches)) { item in
                Button {
                  materialId = item.id
                  query = item.title
                } label: {
                  HStack {
                    Text(item.title).foregroundStyle(Theme.ink)
                    Spacer()
                    Text(item.sku).foregroundStyle(Theme.secondary)
                  }
                  .frame(minHeight: 44)
                  .padding(.horizontal, 12)
                }
                .buttonStyle(.plain)
              }
            }
            .background(.white)
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
          }
        }
        if let material {
          Card {
            VStack(alignment: .leading, spacing: 6) {
              Text(material.title).font(.headline)
              Text("On hand \(WarehouseRules.formatQty(WarehouseRules.onHand(session.snapshot, materialId: material.id))) \(WarehouseRules.unitInfo(material.unit).label)")
                .foregroundStyle(Theme.secondary)
              if type == .return, !jobNumber.trimmingCharacters(in: .whitespaces).isEmpty {
                let job = WarehouseRules.jobBalance(session.snapshot, materialId: material.id, jobNumber: jobNumber)
                Text("Issued \(WarehouseRules.formatQty(job.issued)), returned \(WarehouseRules.formatQty(job.returned)), returnable \(WarehouseRules.formatQty(job.returnable)).")
                  .font(.footnote)
                  .foregroundStyle(Theme.secondary)
              }
            }
          }
          Field(title: "Quantity", text: $quantity, prompt: WarehouseRules.unitInfo(material.unit).integer ? "e.g. 2" : "e.g. 2.5", error: nil, number: true)
        }
        operatorPicker
        if type != .receipt {
          Field(title: "Job number", text: $jobNumber, prompt: "JB13037", error: nil)
        }
        if type == .issue { personPicker(title: "Recipient", empty: "Select recipient") }
        if type == .return { personPicker(title: "Returned by", empty: "Select who returned it") }
        if type == .return {
          Field(title: "PO number (optional)", text: $reference, prompt: "PO12345", error: nil)
        }
        Field(title: "Notes (optional)", text: $notes, prompt: "", error: nil)
        ErrorLine(text: formError)
        Text("This posts the stock book. Names, SKUs, prices, and shelf quantities stay as they are.")
          .font(.footnote)
          .foregroundStyle(Theme.secondary)
        PrimaryButton(title: "Save \(type.label.lowercased())") {
          Task { await save() }
        }
        if material != nil && lockedMaterialId == nil {
          Button("Choose a different material") {
            materialId = ""
            query = ""
          }
          .frame(minHeight: 44)
        }
      }
      .padding(20)
    }
    .background(Theme.canvas)
    .navigationTitle(lockedMaterialId == nil ? "Stock" : type.label)
    .navigationBarTitleDisplayMode(lockedMaterialId == nil ? .inline : .inline)
    .onAppear(perform: prepare)
    .accessibilityIdentifier("screen-stock")
  }

  private var operatorPicker: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text("Operator")
        .font(.subheadline.weight(.semibold))
      Picker("Operator", selection: $operatorName) {
        ForEach(session.snapshot.employees.filter(\.active)) { employee in
          Text(employee.name).tag(employee.name)
        }
      }
      .pickerStyle(.menu)
      .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
    }
  }

  private func personPicker(title: String, empty: String) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(title)
        .font(.subheadline.weight(.semibold))
      Picker(title, selection: $recipient) {
        Text(empty).tag("")
        ForEach(session.snapshot.employees.filter(\.active)) { employee in
          Text(employee.name).tag(employee.name)
        }
      }
      .pickerStyle(.menu)
      .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
    }
  }

  private func prepare() {
    guard !prepared else { return }
    prepared = true
    if operatorName.isEmpty {
      operatorName = WarehouseRules.defaultOperator(employees: session.snapshot.employees)
    }
    guard Launch.screen == "stock", lockedMaterialId == nil else { return }
    type = .issue
    materialId = session.snapshot.materials.first { $0.czCode == "CZ00021" }?.id ?? ""
    quantity = "1"
    jobNumber = "JB13037"
    recipient = "Sam Sun"
    operatorName = "Jack Li"
  }

  private func save() async {
    let draft = MovementDraft(
      type: type,
      materialId: materialId,
      quantity: quantity,
      operatorName: operatorName,
      jobNumber: jobNumber,
      recipient: recipient,
      reference: reference,
      notes: notes
    )
    if let error = await session.postMovement(draft) {
      formError = error
    } else {
      formError = nil
      quantity = ""
      jobNumber = ""
      recipient = ""
      reference = ""
      notes = ""
    }
  }
}

struct HistoryView: View {
  @Environment(WarehouseSession.self) private var session
  @State private var query = ""
  @State private var type: MovementType?

  var body: some View {
    let rows = WarehouseRules.movementsNewestFirst(session.snapshot).filter { movement in
      if let type, movement.type != type { return false }
      if query.trimmingCharacters(in: .whitespaces).isEmpty { return true }
      let material = session.material(movement.materialId)
      let haystack = [material?.title ?? "", material?.sku ?? "", movement.jobNumber, movement.recipient, movement.operatorName].joined(separator: " ")
      return WarehouseRules.textHasAllWords(haystack, query)
    }
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        PageTitle(text: "History")
        SearchBox(text: $query, prompt: "Search job, person, or material")
        ScrollView(.horizontal, showsIndicators: false) {
          HStack(spacing: 8) {
            filterChip("All", selected: type == nil) { type = nil }
            ForEach(MovementType.allCases) { item in
              filterChip(item.label, selected: type == item) { type = item }
            }
          }
        }
        if rows.isEmpty {
          Text("No movements match.")
            .foregroundStyle(Theme.secondary)
        }
        ForEach(rows) { movement in
          Card {
            VStack(alignment: .leading, spacing: 6) {
              HStack {
                Pill(text: movement.type.label, filled: true)
                Spacer()
                Text(WarehouseRules.formatWhen(movement.at))
                  .font(.caption)
                  .foregroundStyle(Theme.secondary)
              }
              Text(session.material(movement.materialId)?.title ?? "Material")
                .font(.headline)
              Text("\(WarehouseRules.formatQty(movement.quantity)) · on hand \(WarehouseRules.formatQty(movement.afterQty))")
              Text("\(movement.operatorName)\(movement.jobNumber.isEmpty ? "" : " · \(movement.jobNumber)")\(movement.recipient.isEmpty ? "" : " · \(movement.recipient)")")
                .font(.subheadline)
                .foregroundStyle(Theme.secondary)
            }
          }
        }
      }
      .padding(20)
    }
    .background(Theme.canvas)
    .navigationTitle("History")
    .navigationBarTitleDisplayMode(.inline)
    .accessibilityIdentifier("screen-history")
  }

  private func filterChip(_ title: String, selected: Bool, action: @escaping () -> Void) -> some View {
    Button(title, action: action)
      .buttonStyle(.plain)
      .font(.subheadline.weight(.semibold))
      .padding(.horizontal, 12)
      .frame(minHeight: 36)
      .foregroundStyle(selected ? Color.white : Theme.ink)
      .background(selected ? Theme.accent : Color.white)
      .clipShape(Capsule())
  }
}
