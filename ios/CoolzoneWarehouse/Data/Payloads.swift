import Foundation

/// Rows sent to Supabase. Stock inserts never carry a supplier, a price, or a shelf write.
enum SupabasePayload {
  static let productionHost = "vpsemuqatdafmezsawbe.supabase.co"

  static func movementRow(_ movement: Movement) -> [String: Any] {
    [
      "id": movement.id,
      "at": movement.at,
      "type": movement.type.rawValue,
      "material_id": movement.materialId,
      "quantity": movement.quantity,
      "before_qty": movement.beforeQty,
      "after_qty": movement.afterQty,
      "operator": movement.operatorName,
      "job_number": movement.jobNumber,
      "recipient": movement.recipient,
      "placement_mode": "none",
      "reference": movement.reference,
      "notes": movement.notes,
    ]
  }

  static func poReceiptRow(_ receipt: PoReceipt) -> [String: Any] {
    var row: [String: Any] = [
      "id": receipt.id,
      "po_number": receipt.poNumber,
      "job_number": receipt.jobNumber,
      "site_address": receipt.siteAddress,
      "received_on": receipt.receivedOn,
      "ordered_by": receipt.orderedBy,
      "operator": receipt.operatorName,
      "items": receipt.items,
      "slip_note": receipt.slipNote,
      "location": receipt.location,
    ]
    if !receipt.supplierId.isEmpty { row["supplier_id"] = receipt.supplierId }
    return row
  }

  static func toolRow(_ checkout: ToolCheckout) -> [String: Any] {
    [
      "id": checkout.id,
      "tool_name": checkout.toolName,
      "employee_id": checkout.employeeId,
      "checked_out_at": checkout.checkedOutAt,
      "job": checkout.job,
      "note": checkout.note,
      "operator": checkout.operatorName,
    ]
  }

  static func toolReturnRow(at: String) -> [String: Any] {
    ["returned_at": at]
  }

  static func serviceHeader(_ receipt: ServicePartReceipt) -> [String: Any] {
    [
      "id": receipt.id,
      "po_number": receipt.poNumber,
      "manufacturer": receipt.manufacturer,
      "received_at": receipt.receivedAt,
      "job": receipt.job,
      "received_by": receipt.receivedBy,
      "notes": receipt.notes,
    ]
  }

  static func serviceLine(_ line: ServicePartLine, receiptId: String) -> [String: Any] {
    [
      "id": line.id,
      "receipt_id": receiptId,
      "part_name": line.partName,
      "part_number": line.partNumber,
      "qty": line.quantity,
    ]
  }

  static func orderStatusRow(
    status: OrderStatus,
    confirmedAt: String?,
    lastChasedAt: String?,
    chaseCount: Int?,
    updatedAt: String
  ) -> [String: Any] {
    var row: [String: Any] = [
      "status": status.rawValue,
      "updated_at": updatedAt,
    ]
    if let confirmedAt { row["confirmed_at"] = confirmedAt }
    if let lastChasedAt { row["last_chased_at"] = lastChasedAt }
    if let chaseCount { row["chase_count"] = chaseCount }
    return row
  }
}

enum SupabaseGuard {
  /// Tests, the screenshot launch, and the mock flag cannot reach production.
  static var blocksProduction: Bool {
    if ProcessInfo.processInfo.environment["CZ_ALLOW_NETWORK"] == "1" { return false }
    let env = ProcessInfo.processInfo.environment
    if env["CZ_MOCK"] == "1" { return true }
    if env["XCTestConfigurationFilePath"] != nil { return true }
    if ProcessInfo.processInfo.arguments.contains("-CZMock") { return true }
    return false
  }

  static func check(url: URL) throws {
    guard blocksProduction, url.host == SupabasePayload.productionHost else { return }
    throw WarehouseError.productionBlocked
  }
}

enum WarehouseError: LocalizedError {
  case productionBlocked
  case http(Int, String)
  case unreadable(String)

  var errorDescription: String? {
    switch self {
    case .productionBlocked:
      return "This build is not allowed to use the production database."
    case .http(let code, let message):
      return message.isEmpty ? "The request failed (\(code))." : message
    case .unreadable(let message):
      return message
    }
  }
}

enum JSONRows {
  static func objects(from data: Data) throws -> [[String: Any]] {
    if data.isEmpty { return [] }
    let value = try JSONSerialization.jsonObject(with: data)
    if let rows = value as? [[String: Any]] { return rows }
    if let row = value as? [String: Any] { return [row] }
    throw WarehouseError.unreadable("The response was not a list of rows.")
  }

  static func string(_ row: [String: Any], _ key: String) -> String {
    let value = row[key]
    if value is NSNull || value == nil { return "" }
    if let text = value as? String { return text }
    if let number = value as? NSNumber { return number.stringValue }
    return ""
  }

  static func optionalString(_ row: [String: Any], _ key: String) -> String? {
    let value = row[key]
    if value is NSNull || value == nil { return nil }
    if let text = value as? String { return text }
    return nil
  }

  static func double(_ row: [String: Any], _ key: String) -> Double {
    let value = row[key]
    if let number = value as? NSNumber { return number.doubleValue }
    if let text = value as? String, let number = Double(text) { return number }
    return 0
  }

  static func int(_ row: [String: Any], _ key: String) -> Int {
    let value = row[key]
    if let number = value as? NSNumber { return number.intValue }
    if let text = value as? String, let number = Int(text) { return number }
    return 0
  }

  static func optionalInt(_ row: [String: Any], _ key: String) -> Int? {
    let value = row[key]
    if value is NSNull || value == nil { return nil }
    if let number = value as? NSNumber { return number.intValue }
    return nil
  }

  static func bool(_ row: [String: Any], _ key: String) -> Bool {
    if let value = row[key] as? Bool { return value }
    if let number = row[key] as? NSNumber { return number.boolValue }
    return false
  }
}
