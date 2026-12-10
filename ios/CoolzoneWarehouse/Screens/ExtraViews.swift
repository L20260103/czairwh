import SwiftUI

struct MapView: View {
  @Environment(WarehouseSession.self) private var session

  var body: some View {
    let cells = displayCells
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        PageTitle(text: "Warehouse map")
        Text("Shelf quantities are shown here and are not changed from this phone.")
          .font(.subheadline)
          .foregroundStyle(Theme.secondary)
        ForEach(cells) { cell in
          Card {
            VStack(alignment: .leading, spacing: 6) {
              Text(title(cell)).font(.headline)
              Text("\(cell.zone) · \(cell.bay)")
                .font(.subheadline)
                .foregroundStyle(Theme.secondary)
              if !cell.notes.isEmpty {
                Text(cell.notes).font(.subheadline)
              }
              let places = placements(cell)
              if places.isEmpty {
                Text("Empty").foregroundStyle(Theme.secondary)
              }
              ForEach(places) { place in
                let name = session.material(place.materialId)?.title ?? "Material"
                Text("\(name) · \(WarehouseRules.formatQty(place.quantity))")
              }
            }
          }
        }
      }
      .padding(20)
    }
    .background(Theme.canvas)
    .navigationTitle("Map")
    .navigationBarTitleDisplayMode(.inline)
    .accessibilityIdentifier("screen-map")
  }

  private var displayCells: [StorageCell] {
    let cells = session.snapshot.cells.sorted { $0.sort < $1.sort }
    let hasK = cells.contains { $0.code == "K1-2" } && cells.contains { $0.code == "K2-2" }
    return cells.filter { cell in
      if hasK && cell.code == "K2-2" { return false }
      return true
    }
  }

  private func title(_ cell: StorageCell) -> String {
    if cell.code == "K1-2" { return "K1-2 + K2-2 · 100mm black pipe" }
    if cell.code == "I1-1" { return "I1-1 · Recycling bin" }
    return cell.code
  }

  private func placements(_ cell: StorageCell) -> [Placement] {
    let codes = cell.code == "K1-2" ? ["K1-2", "K2-2"] : [cell.code]
    return session.snapshot.placements.filter { codes.contains($0.locationCode) }
  }
}

struct ReceiptsView: View {
  @Environment(WarehouseSession.self) private var session
  @State private var adding = false

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        PageTitle(text: "Receipts")
        Text("Goods that arrived against a PO. Nothing is added to stock.")
          .font(.subheadline)
          .foregroundStyle(Theme.secondary)
        if let notice = session.notice {
          Text(notice).font(.subheadline).foregroundStyle(Theme.accent)
        }
        PrimaryButton(title: "Record PO received") { adding = true }
        ForEach(session.snapshot.poReceipts) { receipt in
          Card {
            VStack(alignment: .leading, spacing: 6) {
              HStack {
                Text(receipt.poNumber).font(.headline)
                Spacer()
                Pill(text: "Received", filled: true)
              }
              Text(session.supplierName(receipt.supplierId).isEmpty ? "No supplier" : session.supplierName(receipt.supplierId))
              Text("\(receipt.jobNumber) · ordered by \(receipt.orderedBy)")
                .font(.subheadline)
              Text(WarehouseRules.formatDay(receipt.receivedOn))
                .font(.subheadline)
                .foregroundStyle(Theme.secondary)
              if !receipt.items.isEmpty { Text(receipt.items).font(.subheadline) }
              if !receipt.location.isEmpty {
                Text("LOCATION")
                  .font(.caption.weight(.semibold))
                  .foregroundStyle(Theme.secondary)
                Text(receipt.location)
              }
            }
          }
        }
      }
      .padding(20)
    }
    .background(Theme.canvas)
    .navigationTitle("Receipts")
    .navigationBarTitleDisplayMode(.inline)
    .sheet(isPresented: $adding) { PoForm() }
    .accessibilityIdentifier("screen-receipts")
  }
}

struct PoForm: View {
  @Environment(WarehouseSession.self) private var session
  @Environment(\.dismiss) private var dismiss
  @State private var poNumber = ""
  @State private var jobNumber = ""
  @State private var orderedBy = ""
  @State private var operatorName = ""
  @State private var items = ""
  @State private var slipNote = ""
  @State private var location = ""
  @State private var site = ""
  @State private var supplierId = ""
  @State private var received = Date()
  @State private var error: String?

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 14) {
          Field(title: "PO number", text: $poNumber, prompt: "PO14931")
          Field(title: "Job number", text: $jobNumber, prompt: "JB13037")
          personPicker("Ordered by", selection: $orderedBy)
          personPicker("Received by", selection: $operatorName)
          DatePicker("Received", selection: $received, displayedComponents: .date)
            .frame(minHeight: 44)
          Field(title: "Items", text: $items, prompt: "")
          Field(title: "Site address (optional)", text: $site, prompt: "")
          Field(title: "Packing slip note (optional)", text: $slipNote, prompt: "")
          Field(title: "Location (optional)", text: $location, prompt: "Where the goods were put")
          Text("Location is stored on this receipt only. The warehouse map is not changed.")
            .font(.footnote)
            .foregroundStyle(Theme.secondary)
          supplierPicker
          ErrorLine(text: error)
          PrimaryButton(title: "Save") { Task { await save() } }
        }
        .padding(20)
      }
      .background(Theme.canvas)
      .navigationTitle("Record PO")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
      .onAppear {
        if operatorName.isEmpty { operatorName = WarehouseRules.defaultOperator(employees: session.snapshot.employees) }
        if orderedBy.isEmpty { orderedBy = operatorName }
      }
    }
  }

  private func personPicker(_ title: String, selection: Binding<String>) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(title).font(.subheadline.weight(.semibold))
      Picker(title, selection: selection) {
        Text("Select").tag("")
        ForEach(session.snapshot.employees.filter(\.active)) { employee in
          Text(employee.name).tag(employee.name)
        }
      }
      .pickerStyle(.menu)
      .frame(minHeight: 44, alignment: .leading)
    }
  }

  private var supplierPicker: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text("Supplier (optional)").font(.subheadline.weight(.semibold))
      Picker("Supplier", selection: $supplierId) {
        Text("None").tag("")
        ForEach(session.snapshot.suppliers) { supplier in
          Text(supplier.name).tag(supplier.id)
        }
      }
      .pickerStyle(.menu)
      .frame(minHeight: 44, alignment: .leading)
    }
  }

  private func save() async {
    let draft = WarehouseRules.PoDraft(
      poNumber: poNumber,
      supplierId: supplierId,
      jobNumber: jobNumber,
      siteAddress: site,
      receivedOn: WarehouseRules.dayString(received),
      orderedBy: orderedBy,
      operatorName: operatorName,
      items: items,
      slipNote: slipNote,
      location: location
    )
    error = await session.savePo(draft)
    if error == nil { dismiss() }
  }
}

struct ToolsView: View {
  @Environment(WarehouseSession.self) private var session
  @State private var adding = false
  @State private var error: String?

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        PageTitle(text: "Tools")
        Text("Equipment signed out to a person. Marking it returned does not post a movement.")
          .font(.subheadline)
          .foregroundStyle(Theme.secondary)
        ErrorLine(text: error)
        if let notice = session.notice { Text(notice).font(.subheadline).foregroundStyle(Theme.accent) }
        PrimaryButton(title: "Sign out a tool") { adding = true }
        ForEach(session.snapshot.toolCheckouts) { checkout in
          Card {
            VStack(alignment: .leading, spacing: 6) {
              Text(checkout.toolName).font(.headline)
              Text(session.employeeName(checkout.employeeId))
              Text(checkout.job.isEmpty ? "No job" : checkout.job)
                .font(.subheadline)
                .foregroundStyle(Theme.secondary)
              Text(checkout.returnedAt.isEmpty ? "Out · \(WarehouseRules.formatWhen(checkout.checkedOutAt))" : "Returned · \(WarehouseRules.formatWhen(checkout.returnedAt))")
                .font(.subheadline)
              if checkout.returnedAt.isEmpty {
                Button("Mark returned") { Task { error = await session.returnTool(checkout) } }
                  .frame(minHeight: 44)
              }
            }
          }
        }
      }
      .padding(20)
    }
    .background(Theme.canvas)
    .navigationTitle("Tools")
    .navigationBarTitleDisplayMode(.inline)
    .sheet(isPresented: $adding) { ToolForm() }
    .accessibilityIdentifier("screen-tools")
  }
}

struct ToolForm: View {
  @Environment(WarehouseSession.self) private var session
  @Environment(\.dismiss) private var dismiss
  @State private var toolName = ""
  @State private var employeeId = ""
  @State private var job = ""
  @State private var note = ""
  @State private var operatorName = ""
  @State private var when = Date()
  @State private var error: String?

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 14) {
          Field(title: "Tool", text: $toolName, prompt: "Scissor lift")
          VStack(alignment: .leading, spacing: 6) {
            Text("Signed out to").font(.subheadline.weight(.semibold))
            Picker("Person", selection: $employeeId) {
              Text("Select").tag("")
              ForEach(session.snapshot.employees.filter(\.active)) { employee in
                Text(employee.name).tag(employee.id)
              }
            }
            .pickerStyle(.menu)
            .frame(minHeight: 44, alignment: .leading)
          }
          Field(title: "Job (optional)", text: $job, prompt: "JB13037")
          DatePicker("When", selection: $when).frame(minHeight: 44)
          Field(title: "Note (optional)", text: $note, prompt: "")
          ErrorLine(text: error)
          PrimaryButton(title: "Save") { Task { await save() } }
        }
        .padding(20)
      }
      .background(Theme.canvas)
      .navigationTitle("Sign out")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
      .onAppear {
        operatorName = WarehouseRules.defaultOperator(employees: session.snapshot.employees)
      }
    }
  }

  private func save() async {
    let draft = WarehouseRules.ToolDraft(toolName: toolName, employeeId: employeeId, job: job, note: note, operatorName: operatorName)
    error = await session.saveTool(draft, at: when)
    if error == nil { dismiss() }
  }
}

struct ServicesView: View {
  @Environment(WarehouseSession.self) private var session
  @State private var adding = false

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        PageTitle(text: "Services")
        Text("Spare parts from a manufacturer. Not warehouse stock.")
          .font(.subheadline)
          .foregroundStyle(Theme.secondary)
        if let notice = session.notice { Text(notice).font(.subheadline).foregroundStyle(Theme.accent) }
        PrimaryButton(title: "Record service parts") { adding = true }
        ForEach(session.snapshot.serviceReceipts) { receipt in
          Card {
            VStack(alignment: .leading, spacing: 6) {
              Text(receipt.poNumber).font(.headline)
              Text(receipt.manufacturer)
              Text("\(receipt.job) · \(receipt.receivedBy)")
                .font(.subheadline)
                .foregroundStyle(Theme.secondary)
              Text(WarehouseRules.formatDay(receipt.receivedAt))
                .font(.subheadline)
              ForEach(receipt.lines) { line in
                Text("\(line.partName) \(line.partNumber) · \(line.quantity)")
                  .font(.subheadline)
              }
            }
          }
        }
      }
      .padding(20)
    }
    .background(Theme.canvas)
    .navigationTitle("Services")
    .navigationBarTitleDisplayMode(.inline)
    .sheet(isPresented: $adding) { ServiceForm() }
    .accessibilityIdentifier("screen-services")
  }
}

struct ServiceForm: View {
  @Environment(WarehouseSession.self) private var session
  @Environment(\.dismiss) private var dismiss
  @State private var poNumber = ""
  @State private var manufacturer = "Daikin Australia"
  @State private var other = ""
  @State private var job = ""
  @State private var receivedBy = ""
  @State private var notes = ""
  @State private var received = Date()
  @State private var partName = ""
  @State private var partNumber = ""
  @State private var quantity = "1"
  @State private var error: String?

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 14) {
          Field(title: "PO number", text: $poNumber, prompt: "PO16001")
          Picker("Manufacturer", selection: $manufacturer) {
            ForEach(WarehouseRules.serviceManufacturers, id: \.self) { name in
              Text(name).tag(name)
            }
            Text("Other").tag("other")
          }
          .pickerStyle(.menu)
          .frame(minHeight: 44, alignment: .leading)
          if manufacturer == "other" {
            Field(title: "Manufacturer", text: $other, prompt: "")
          }
          DatePicker("Received", selection: $received, displayedComponents: .date).frame(minHeight: 44)
          Field(title: "Job (optional)", text: $job, prompt: "JB13037")
          Field(title: "Received by", text: $receivedBy, prompt: "Jack Li")
          Field(title: "Part name", text: $partName, prompt: "Fan motor")
          Field(title: "Part number", text: $partNumber, prompt: "DK-100")
          Field(title: "Quantity", text: $quantity, prompt: "1", number: true)
          Field(title: "Notes (optional)", text: $notes, prompt: "")
          ErrorLine(text: error)
          PrimaryButton(title: "Save") { Task { await save() } }
        }
        .padding(20)
      }
      .background(Theme.canvas)
      .navigationTitle("Service parts")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
      .onAppear {
        if receivedBy.isEmpty { receivedBy = WarehouseRules.defaultOperator(employees: session.snapshot.employees) }
      }
    }
  }

  private func save() async {
    let draft = WarehouseRules.ServiceDraft(
      poNumber: poNumber,
      manufacturer: manufacturer,
      otherManufacturer: other,
      receivedOn: WarehouseRules.dayString(received),
      job: job,
      receivedBy: receivedBy,
      notes: notes,
      lines: [WarehouseRules.ServiceLineDraft(partName: partName, partNumber: partNumber, quantity: quantity)]
    )
    error = await session.saveService(draft)
    if error == nil { dismiss() }
  }
}
