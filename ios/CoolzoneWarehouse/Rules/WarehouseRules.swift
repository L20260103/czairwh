import Foundation

/// Stock rules copied from the website. Posting updates the stock book only.
/// Names, SKUs, prices, shelf quantities, and earlier movements are not rewritten here.
enum WarehouseRules {
  /// A check that failed with field messages. Not `Result`, because the messages are not an `Error`.
  enum Checked<Value> {
    case success(Value)
    case failure([String: String])
  }

  enum QtyParse {
    case success(Double)
    case failure(String)
  }

  static let quantityScale = 100
  static let maxQuantity = 99_999.99
  static let duplicateWindow: TimeInterval = 30
  static let defaultOperatorName = "Jack Li"
  static let consumablesNameEn = "Installation Consumables"
  static let consumablesNameZh = "安装耗材"
  static let maxLength = (
    operatorName: 40,
    job: 40,
    recipient: 40,
    reference: 80,
    notes: 200
  )

  struct UnitInfo {
    var code: String
    var label: String
    var integer: Bool
  }

  static let units: [UnitInfo] = [
    UnitInfo(code: "piece", label: "piece", integer: true),
    UnitInfo(code: "set", label: "set", integer: true),
    UnitInfo(code: "unit", label: "unit", integer: true),
    UnitInfo(code: "roll", label: "roll", integer: true),
    UnitInfo(code: "bottle", label: "bottle", integer: true),
    UnitInfo(code: "box", label: "box", integer: true),
    UnitInfo(code: "pair", label: "pair", integer: true),
    UnitInfo(code: "pack", label: "pack", integer: true),
    UnitInfo(code: "length", label: "length", integer: true),
    UnitInfo(code: "metre", label: "metre", integer: false),
    UnitInfo(code: "kg", label: "kilogram", integer: false),
    UnitInfo(code: "litre", label: "litre", integer: false),
    UnitInfo(code: "sqm", label: "square metre", integer: false),
  ]

  enum QtyMode {
    case movement
    case minimum
    case count
  }

  static func unitInfo(_ code: String) -> UnitInfo {
    units.first { $0.code == code } ?? UnitInfo(code: code, label: code, integer: false)
  }

  static func toCents(_ value: Double) -> Int {
    guard value.isFinite else { return .min }
    return Int((value * Double(quantityScale)).rounded())
  }

  static func fromCents(_ cents: Int) -> Double {
    Double(cents) / Double(quantityScale)
  }

  static func formatQty(_ value: Double) -> String {
    let cents = toCents(value)
    guard cents != .min else { return "—" }
    let sign = cents < 0 ? "-" : ""
    let absolute = abs(cents)
    let whole = absolute / quantityScale
    let fraction = absolute % quantityScale
    if fraction == 0 { return "\(sign)\(whole)" }
    if fraction % 10 == 0 { return "\(sign)\(whole).\(fraction / 10)" }
    return "\(sign)\(whole).\(String(format: "%02d", fraction))"
  }

  static func formatMoney(_ value: Double) -> String {
    String(format: "$%.2f", value)
  }

  static func incGst(_ exGst: Double) -> Double {
    (exGst * 1.1 * 100).rounded() / 100
  }

  static func normalizeText(_ value: String) -> String {
    value
      .split(whereSeparator: { $0.isWhitespace })
      .joined(separator: " ")
  }

  static func normalizeKey(_ value: String) -> String {
    normalizeText(value).lowercased()
  }

  static func defaultOperator(employees: [Employee]) -> String {
    let target = normalizeKey(defaultOperatorName)
    let matches = employees.filter { normalizeKey($0.name) == target }
    return matches.first(where: \.active)?.name ?? matches.first?.name ?? defaultOperatorName
  }

  static func onHandCents(_ snapshot: Snapshot, materialId: String) -> Int {
    snapshot.movements.reduce(0) { total, movement in
      guard movement.materialId == materialId else { return total }
      return total + signedCents(movement.type, movement.quantity)
    }
  }

  static func onHand(_ snapshot: Snapshot, materialId: String) -> Double {
    fromCents(onHandCents(snapshot, materialId: materialId))
  }

  static func signedCents(_ type: MovementType, _ quantity: Double) -> Int {
    let cents = toCents(quantity)
    return type == .issue ? -cents : cents
  }

  static func stockedMaterialIds(_ snapshot: Snapshot) -> Set<String> {
    Set(snapshot.movements.map(\.materialId))
  }

  static func jobBalance(_ snapshot: Snapshot, materialId: String, jobNumber: String) -> JobBalance {
    let key = normalizeKey(jobNumber)
    guard !key.isEmpty else { return JobBalance(issued: 0, returned: 0, returnable: 0) }
    var issued = 0
    var returned = 0
    for movement in snapshot.movements where movement.materialId == materialId && normalizeKey(movement.jobNumber) == key {
      if movement.type == .issue { issued += toCents(movement.quantity) }
      if movement.type == .return { returned += toCents(movement.quantity) }
    }
    return JobBalance(
      issued: fromCents(issued),
      returned: fromCents(returned),
      returnable: fromCents(max(0, issued - returned))
    )
  }

  static func parseQuantity(_ input: String, unitCode: String, mode: QtyMode) -> QtyParse {
    let unit = unitInfo(unitCode)
    let text = input.trimmingCharacters(in: .whitespacesAndNewlines)
    let allowZero = mode == .minimum || mode == .count
    if text.isEmpty {
      return .failure(mode == .minimum ? "Enter a minimum. Use 0 to stop watching it." : "Enter a quantity.")
    }
    if text.contains(",") || text.contains("，") {
      return .failure("Use a decimal point, for example 2.5, not a comma.")
    }
    guard text.range(of: "^[0-9.]+$", options: .regularExpression) != nil else {
      return .failure("Quantity can only contain digits and a decimal point.")
    }
    let pattern = unit.integer ? "^(?:0|[1-9]\\d*)$" : "^(?:0|[1-9]\\d*)(?:\\.\\d{1,2})?$"
    guard text.range(of: pattern, options: .regularExpression) != nil else {
      let message = unit.integer
        ? "\(unit.label) only accepts whole numbers."
        : "\(unit.label) allows at most 2 decimal places."
      return .failure(message)
    }
    guard let number = Double(text), number.isFinite else {
      return .failure("Quantity is not valid.")
    }
    let value = fromCents(toCents(number))
    if value < 0 { return .failure("Quantity cannot be negative.") }
    if value == 0 {
      return allowZero ? .success(0) : .failure("Quantity must be greater than 0.")
    }
    if value > maxQuantity {
      return .failure("One entry cannot exceed \(formatQty(maxQuantity)).")
    }
    return .success(value)
  }

  static func validateMovement(
    _ snapshot: Snapshot,
    draft: MovementDraft,
    at: Date
  ) -> Checked<Movement> {
    var errors: [String: String] = [:]
    let material = snapshot.materials.first { $0.id == draft.materialId }
    if draft.materialId.isEmpty || material == nil {
      errors["materialId"] = "Choose a material."
    } else if material?.active == false {
      errors["materialId"] = "This material is inactive and cannot be posted."
    }

    var quantity = 0.0
    if let material, errors["materialId"] == nil {
      switch parseQuantity(draft.quantity, unitCode: material.unit, mode: .movement) {
      case .success(let value):
        quantity = value
      case .failure(let message):
        errors["quantity"] = message
      }
    } else if draft.quantity.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
      errors["quantity"] = "Enter a quantity."
    }

    let operatorName = normalizeText(draft.operatorName)
    let jobNumber = draft.type == .receipt ? "" : normalizeText(draft.jobNumber)
    let recipient = draft.type == .receipt ? "" : normalizeText(draft.recipient)
    let reference = normalizeText(draft.reference)
    let notes = normalizeText(draft.notes)

    if operatorName.isEmpty { errors["operator"] = "Enter an operator." }
    if let message = tooLong(operatorName, maxLength.operatorName, "Operator") { errors["operator"] = message }

    if draft.type != .receipt && jobNumber.isEmpty {
      errors["jobNumber"] = draft.type == .issue ? "An issue needs a job number." : "A return needs a job number."
    }
    if let message = tooLong(jobNumber, maxLength.job, "Job") { errors["jobNumber"] = message }

    if draft.type == .issue && recipient.isEmpty { errors["recipient"] = "An issue needs a recipient." }
    if draft.type == .return && recipient.isEmpty { errors["recipient"] = "Choose who returned it." }
    if let message = tooLong(recipient, maxLength.recipient, "Recipient") { errors["recipient"] = message }
    if let message = tooLong(reference, maxLength.reference, "Reference") { errors["reference"] = message }
    if let message = tooLong(notes, maxLength.notes, "Notes") { errors["notes"] = message }

    if let material, errors["quantity"] == nil, quantity > 0 {
      let current = onHandCents(snapshot, materialId: material.id)
      if draft.type == .issue && toCents(quantity) > current {
        let unit = unitInfo(material.unit)
        errors["quantity"] = "Not enough stock. On hand is \(formatQty(fromCents(current))) \(unit.label). Cannot issue \(formatQty(quantity)) \(unit.label)."
      }
      if draft.type == .return, !jobNumber.isEmpty, errors["jobNumber"] == nil {
        let job = jobBalance(snapshot, materialId: material.id, jobNumber: jobNumber)
        if toCents(job.issued) > 0 && toCents(quantity) > toCents(job.returnable) {
          let unit = unitInfo(material.unit)
          errors["quantity"] = "Return exceeds what this job took. \(formatQty(job.returnable)) \(unit.label) can still be returned (issued \(formatQty(job.issued)), returned \(formatQty(job.returned)))."
        }
      }
    }

    if !errors.isEmpty { return .failure(errors) }
    guard let material else { return .failure(errors) }

    let movement = Movement(
      id: "",
      at: isoString(at),
      type: draft.type,
      materialId: material.id,
      quantity: quantity,
      beforeQty: 0,
      afterQty: 0,
      operatorName: operatorName,
      jobNumber: jobNumber,
      recipient: recipient,
      supplierId: "",
      supplierCode: "",
      unitPriceExGst: nil,
      reference: reference,
      notes: notes,
      locationCode: "",
      poNumber: ""
    )
    if isDuplicate(snapshot, movement, at: at) {
      return .failure([
        "form": "This is identical to a movement just saved. Wait a few seconds, or add a note if it is a separate entry.",
      ])
    }
    return .success(movement)
  }

  /// Appends one movement. Catalogue rows, offers, shelf quantities, and older movements stay as they were.
  static func post(
    _ snapshot: Snapshot,
    draft: MovementDraft,
    id: String,
    at: Date
  ) -> Checked<(movement: Movement, snapshot: Snapshot)> {
    switch validateMovement(snapshot, draft: draft, at: at) {
    case .failure(let errors):
      return .failure(errors)
    case .success(var movement):
      let before = onHandCents(snapshot, materialId: movement.materialId)
      let after = before + signedCents(movement.type, movement.quantity)
      movement.id = id
      movement.at = isoString(at)
      movement.beforeQty = fromCents(before)
      movement.afterQty = fromCents(after)
      movement.supplierId = ""
      movement.supplierCode = ""
      movement.unitPriceExGst = nil
      movement.locationCode = ""
      movement.poNumber = ""
      var next = snapshot
      next.movements.append(movement)
      return .success((movement, next))
    }
  }

  static func isDuplicate(_ snapshot: Snapshot, _ movement: Movement, at: Date) -> Bool {
    let fingerprint = movementFingerprint(movement)
    return snapshot.movements.contains { existing in
      guard let existingDate = parseDate(existing.at) else { return false }
      if abs(at.timeIntervalSince(existingDate)) > duplicateWindow { return false }
      return movementFingerprint(existing) == fingerprint
    }
  }

  static func movementFingerprint(_ movement: Movement) -> String {
    [
      movement.type.rawValue,
      movement.materialId,
      String(toCents(movement.quantity)),
      movement.operatorName.lowercased(),
      normalizeKey(movement.jobNumber),
      movement.recipient.lowercased(),
      movement.supplierId,
      movement.supplierCode.lowercased(),
      movement.unitPriceExGst.map { String($0) } ?? "",
      movement.reference.lowercased(),
      movement.notes.lowercased(),
      movement.locationCode,
    ].joined(separator: "|")
  }

  static func searchWords(_ raw: String) -> [String] {
    raw.split(whereSeparator: { $0.isWhitespace }).map { $0.lowercased() }
  }

  static func textHasAllWords(_ haystack: String, _ raw: String) -> Bool {
    let words = searchWords(raw)
    if words.isEmpty { return true }
    let text = haystack.lowercased()
    return words.allSatisfy { text.contains($0) }
  }

  static func materialMatches(_ material: Material, query: String, supplierCodes: String) -> Bool {
    let haystack = [material.sku, material.czCode, material.nameEn, material.nameZh, supplierCodes].joined(separator: " ")
    return textHasAllWords(haystack, query)
  }

  static func categoryAndDescendants(_ rootId: String, categories: [Category]) -> Set<String> {
    var children: [String: [String]] = [:]
    for category in categories {
      if let parent = category.parentId {
        children[parent, default: []].append(category.id)
      }
    }
    var ids: Set<String> = [rootId]
    var stack = [rootId]
    while let id = stack.popLast() {
      for child in children[id] ?? [] {
        if ids.contains(child) { continue }
        ids.insert(child)
        stack.append(child)
      }
    }
    return ids
  }

  static func filteredMaterials(
    _ snapshot: Snapshot,
    query: String,
    categoryId: String?
  ) -> [Material] {
    let allowed = categoryId.map { categoryAndDescendants($0, categories: snapshot.categories) }
    let codes = supplierCodesByMaterial(snapshot)
    return snapshot.materials
      .filter(\.active)
      .filter { material in
        if let allowed, !allowed.contains(material.categoryId) { return false }
        return materialMatches(material, query: query, supplierCodes: codes[material.id] ?? "")
      }
      .sorted { $0.sku.localizedCaseInsensitiveCompare($1.sku) == .orderedAscending }
  }

  static func supplierCodesByMaterial(_ snapshot: Snapshot) -> [String: String] {
    var codes: [String: [String]] = [:]
    for offer in snapshot.offers where !offer.supplierCode.isEmpty {
      codes[offer.materialId, default: []].append(offer.supplierCode)
    }
    return codes.mapValues { $0.joined(separator: " ") }
  }

  static func isConsumablesRoot(_ category: Category) -> Bool {
    guard category.parentId == nil else { return false }
    let english = normalizeText(category.nameEn)
    let chinese = normalizeText(category.nameZh)
    return english == consumablesNameEn || chinese == consumablesNameZh
  }

  static func consumableCategoryIds(_ categories: [Category]) -> Set<String> {
    let byId = Dictionary(categories.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
    var ids = Set<String>()
    for start in categories {
      var seen = Set<String>()
      var trail: [String] = []
      var current: Category? = start
      while let node = current, !seen.contains(node.id) {
        seen.insert(node.id)
        trail.append(node.id)
        if isConsumablesRoot(node) {
          ids.formUnion(trail)
          break
        }
        current = node.parentId.flatMap { byId[$0] }
      }
    }
    return ids
  }

  static func reorderShortfall(minStock: Double, onHand: Double, stocked: Bool, consumable: Bool) -> Double {
    if !stocked || !consumable || toCents(minStock) <= 0 { return 0 }
    let shortfall = toCents(minStock) - toCents(onHand)
    return shortfall > 0 ? fromCents(shortfall) : 0
  }

  static func reorderSuggestions(_ snapshot: Snapshot) -> [ReorderSuggestion] {
    let stocked = stockedMaterialIds(snapshot)
    let consumable = consumableCategoryIds(snapshot.categories)
    return snapshot.materials.compactMap { material in
      let onHand = onHand(snapshot, materialId: material.id)
      let suggested = reorderShortfall(
        minStock: material.minStock,
        onHand: onHand,
        stocked: stocked.contains(material.id),
        consumable: consumable.contains(material.categoryId)
      )
      guard suggested > 0 else { return nil }
      return ReorderSuggestion(material: material, onHand: onHand, suggested: suggested)
    }
    .sorted { lhs, rhs in
      let left = Double(toCents(lhs.onHand)) / Double(max(toCents(lhs.material.minStock), 1))
      let right = Double(toCents(rhs.onHand)) / Double(max(toCents(rhs.material.minStock), 1))
      if left != right { return left < right }
      return lhs.material.sku.localizedCaseInsensitiveCompare(rhs.material.sku) == .orderedAscending
    }
  }

  static func isOpenChased(_ order: SupplierOrder) -> Bool {
    guard order.status == .awaitingReply else { return false }
    return order.chaseCount > 0 || !normalizeText(order.lastChasedAt).isEmpty
  }

  static func orderMatches(_ order: SupplierOrder, filter: OrderFilter) -> Bool {
    switch filter {
    case .all:
      return true
    case .chased:
      return isOpenChased(order)
    case .awaitingReply:
      return order.status == .awaitingReply && !isOpenChased(order)
    case .confirmed:
      return order.status == .confirmed
    case .partial:
      return order.status == .partial
    case .delivered:
      return order.status == .delivered
    }
  }

  static func isDeliveryOverdue(_ order: SupplierOrder, now: Date = Date()) -> Bool {
    if order.status == .delivered || order.status == .cancelled { return false }
    guard let due = parseDate(order.requiredDeliveryAt) else { return false }
    return due < now
  }

  static func isReplyLate(_ order: SupplierOrder, now: Date = Date()) -> Bool {
    if order.status != .awaitingReply || isDeliveryOverdue(order, now: now) { return false }
    guard let reply = parseDate(order.replyBy) else { return false }
    return reply < now
  }

  static func compareOrders(_ lhs: SupplierOrder, _ rhs: SupplierOrder) -> Bool {
    let rank: [OrderStatus: Int] = [
      .awaitingReply: 0, .confirmed: 1, .partial: 2, .delivered: 3, .cancelled: 4,
    ]
    let left = rank[lhs.status] ?? 9
    let right = rank[rhs.status] ?? 9
    if left != right { return left < right }
    let leftDue = parseDate(lhs.replyBy) ?? .distantFuture
    let rightDue = parseDate(rhs.replyBy) ?? .distantFuture
    if lhs.status == .awaitingReply { return leftDue < rightDue }
    if leftDue != rightDue { return leftDue > rightDue }
    return lhs.poNumber.localizedCaseInsensitiveCompare(rhs.poNumber) == .orderedAscending
  }

  static func chaseLine(_ order: SupplierOrder) -> String {
    let count = order.chaseCount > 0 ? order.chaseCount : (normalizeText(order.lastChasedAt).isEmpty ? 0 : 1)
    guard count > 0 else { return "" }
    let times = "Chased \(count) \(count == 1 ? "time" : "times")"
    guard !normalizeText(order.lastChasedAt).isEmpty else { return times }
    return "\(times) · \(formatDue(order.lastChasedAt))"
  }

  struct PoDraft {
    var poNumber: String
    var supplierId: String
    var jobNumber: String
    var siteAddress: String
    var receivedOn: String
    var orderedBy: String
    var operatorName: String
    var items: String
    var slipNote: String
    var location: String
  }

  static func validatePoReceipt(_ draft: PoDraft) -> Checked<PoDraft> {
    var errors: [String: String] = [:]
    let poNumber = normalizeText(draft.poNumber)
    let jobNumber = normalizeText(draft.jobNumber)
    let orderedBy = normalizeText(draft.orderedBy)
    let operatorName = normalizeText(draft.operatorName)
    let location = normalizeText(draft.location)
    if poNumber.isEmpty { errors["poNumber"] = "Enter the PO number." }
    else if poNumber.count > 40 { errors["poNumber"] = "PO number must be 40 characters or fewer." }
    if jobNumber.isEmpty { errors["jobNumber"] = "Enter the job." }
    else if jobNumber.count > 80 { errors["jobNumber"] = "Job number must be 80 characters or fewer." }
    if orderedBy.isEmpty { errors["orderedBy"] = "Choose who ordered it." }
    if operatorName.isEmpty { errors["operator"] = "Choose who received it." }
    if !draft.receivedOn.isEmpty && draft.receivedOn.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) == nil {
      errors["receivedOn"] = "Choose the date it was received."
    }
    if draft.receivedOn.isEmpty { errors["receivedOn"] = "Choose the date it was received." }
    if location.count > 160 { errors["location"] = "Location must be 160 characters or fewer." }
    if !errors.isEmpty { return .failure(errors) }
    var value = draft
    value.poNumber = poNumber
    value.jobNumber = jobNumber
    value.orderedBy = orderedBy
    value.operatorName = operatorName
    value.location = location
    value.siteAddress = normalizeText(draft.siteAddress)
    value.items = draft.items.trimmingCharacters(in: .whitespacesAndNewlines)
    value.slipNote = draft.slipNote.trimmingCharacters(in: .whitespacesAndNewlines)
    return .success(value)
  }

  struct ToolDraft {
    var toolName: String
    var employeeId: String
    var job: String
    var note: String
    var operatorName: String
  }

  static func validateTool(_ draft: ToolDraft) -> Checked<ToolDraft> {
    var errors: [String: String] = [:]
    let toolName = normalizeText(draft.toolName)
    let operatorName = normalizeText(draft.operatorName)
    let job = normalizeText(draft.job)
    if toolName.isEmpty { errors["toolName"] = "Enter the tool." }
    else if toolName.count > 80 { errors["toolName"] = "Tool name must be 80 characters or fewer." }
    if draft.employeeId.isEmpty { errors["employeeId"] = "Choose who has it." }
    if operatorName.isEmpty { errors["operator"] = "Choose who recorded it." }
    if job.count > 80 { errors["job"] = "Job must be 80 characters or fewer." }
    if !errors.isEmpty { return .failure(errors) }
    var value = draft
    value.toolName = toolName
    value.operatorName = operatorName
    value.job = job
    value.note = draft.note.trimmingCharacters(in: .whitespacesAndNewlines)
    return .success(value)
  }

  struct ServiceLineDraft {
    var partName: String
    var partNumber: String
    var quantity: String
  }

  struct ServiceDraft {
    var poNumber: String
    var manufacturer: String
    var otherManufacturer: String
    var receivedOn: String
    var job: String
    var receivedBy: String
    var notes: String
    var lines: [ServiceLineDraft]
  }

  struct ServiceValue {
    var poNumber: String
    var manufacturer: String
    var receivedAt: String
    var job: String
    var receivedBy: String
    var notes: String
    var lines: [(name: String, number: String, quantity: Int)]
  }

  static let serviceManufacturers = ["Daikin Australia", "Hisense"]

  static func validateService(_ draft: ServiceDraft) -> Checked<ServiceValue> {
    var errors: [String: String] = [:]
    let poNumber = normalizeText(draft.poNumber)
    let manufacturer = normalizeText(draft.manufacturer == "other" ? draft.otherManufacturer : draft.manufacturer)
    if poNumber.isEmpty || poNumber.count > 40 { errors["poNumber"] = "Enter the PO number." }
    if manufacturer.isEmpty || manufacturer.count > 80 { errors["manufacturer"] = "Choose the manufacturer." }
    if draft.receivedOn.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) == nil {
      errors["receivedOn"] = "Enter the date as yyyy-mm-dd."
    }
    let lines: [(name: String, number: String, quantity: Int)] = draft.lines.compactMap { line in
      let name = normalizeText(line.partName)
      let number = normalizeText(line.partNumber)
      guard !name.isEmpty || !number.isEmpty else { return nil }
      return (name: name, number: number, quantity: Int(line.quantity) ?? 0)
    }
    if lines.isEmpty || lines.contains(where: { $0.name.isEmpty || $0.quantity < 1 || $0.quantity > 9999 }) {
      errors["lines"] = "Each part needs a name and a quantity of at least 1."
    }
    if !errors.isEmpty { return .failure(errors) }
    return .success(ServiceValue(
      poNumber: poNumber,
      manufacturer: manufacturer,
      receivedAt: draft.receivedOn,
      job: normalizeText(draft.job),
      receivedBy: normalizeText(draft.receivedBy),
      notes: draft.notes.trimmingCharacters(in: .whitespacesAndNewlines),
      lines: lines
    ))
  }

  static func productShowsReorderStatus() -> Bool { false }

  static func movementsNewestFirst(_ snapshot: Snapshot) -> [Movement] {
    snapshot.movements.sorted { lhs, rhs in
      let left = parseDate(lhs.at) ?? .distantPast
      let right = parseDate(rhs.at) ?? .distantPast
      if left != right { return left > right }
      return lhs.id > rhs.id
    }
  }

  static func parseDate(_ iso: String) -> Date? {
    let fractional = ISO8601DateFormatter()
    fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    if let date = fractional.date(from: iso) { return date }
    let plain = ISO8601DateFormatter()
    plain.formatOptions = [.withInternetDateTime]
    if let date = plain.date(from: iso) { return date }
    let day = DateFormatter()
    day.calendar = Calendar(identifier: .gregorian)
    day.locale = Locale(identifier: "en_AU_POSIX")
    day.timeZone = TimeZone(secondsFromGMT: 0)
    day.dateFormat = "yyyy-MM-dd"
    return day.date(from: iso)
  }

  static func isoString(_ date: Date) -> String {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return formatter.string(from: date)
  }

  static func dayString(_ date: Date) -> String {
    let formatter = DateFormatter()
    formatter.calendar = Calendar(identifier: .gregorian)
    formatter.locale = Locale(identifier: "en_AU_POSIX")
    formatter.timeZone = TimeZone(identifier: "Australia/Melbourne")
    formatter.dateFormat = "yyyy-MM-dd"
    return formatter.string(from: date)
  }

  static func formatDay(_ iso: String) -> String {
    guard let date = parseDate(iso) else { return iso }
    let formatter = DateFormatter()
    formatter.calendar = Calendar(identifier: .gregorian)
    formatter.locale = Locale(identifier: "en_AU")
    formatter.timeZone = TimeZone(identifier: "Australia/Melbourne")
    formatter.dateFormat = "d MMM yyyy"
    return formatter.string(from: date)
  }

  static func formatDue(_ iso: String) -> String {
    guard let date = parseDate(iso) else { return iso.isEmpty ? "No due time" : iso }
    let formatter = DateFormatter()
    formatter.calendar = Calendar(identifier: .gregorian)
    formatter.locale = Locale(identifier: "en_AU")
    formatter.timeZone = TimeZone(identifier: "Australia/Melbourne")
    formatter.dateFormat = "d MMM, HH:mm"
    let text = formatter.string(from: date)
    if text.hasSuffix(", 00:00") { return String(text.dropLast(7)) }
    return text
  }

  static func formatWhen(_ iso: String) -> String {
    guard let date = parseDate(iso) else { return iso }
    let formatter = DateFormatter()
    formatter.calendar = Calendar(identifier: .gregorian)
    formatter.locale = Locale(identifier: "en_AU")
    formatter.timeZone = TimeZone(identifier: "Australia/Melbourne")
    formatter.dateFormat = "d MMM yyyy, HH:mm"
    return formatter.string(from: date)
  }

  private static func tooLong(_ value: String, _ max: Int, _ label: String) -> String? {
    value.count > max ? "\(label) cannot be longer than \(max) characters." : nil
  }
}
