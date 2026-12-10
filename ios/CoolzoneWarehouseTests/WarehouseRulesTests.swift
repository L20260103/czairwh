import XCTest
@testable import CoolzoneWarehouse

final class WarehouseRulesTests: XCTestCase {
  func testIssueNeedsJobRecipientAndStock() {
    let snapshot = DemoData.snapshot()
    let missingJob = draft(type: .issue, quantity: "1", job: "", recipient: "Sam Sun")
    XCTAssertEqual(error(snapshot, missingJob, at: now)?["jobNumber"], "An issue needs a job number.")

    let missingPerson = draft(type: .issue, quantity: "1", job: "JB13037", recipient: "")
    XCTAssertEqual(error(snapshot, missingPerson, at: now)?["recipient"], "An issue needs a recipient.")

    let tooMany = draft(type: .issue, quantity: "5", job: "JB14000", recipient: "Sam Sun")
    XCTAssertTrue(error(snapshot, tooMany, at: now)?["quantity"]?.contains("On hand is 4") == true)

    let ok = draft(type: .issue, quantity: "4", job: "JB14000", recipient: "Sam Sun")
    XCTAssertNil(error(snapshot, ok, at: now))
  }

  func testReturnIsCappedUnlessTheJobHadNoIssue() {
    let snapshot = DemoData.snapshot()
    let tooMany = draft(type: .return, quantity: "27", job: "JB13037", recipient: "Sam Sun")
    XCTAssertTrue(error(snapshot, tooMany, at: now)?["quantity"]?.contains("can still be returned") == true)

    let exact = draft(type: .return, quantity: "26", job: "JB13037", recipient: "Sam Sun")
    XCTAssertNil(error(snapshot, exact, at: now))

    let missingPerson = draft(type: .return, quantity: "1", job: "JB13037", recipient: "")
    XCTAssertEqual(error(snapshot, missingPerson, at: now)?["recipient"], "Choose who returned it.")

    let noIssue = draft(type: .return, materialId: DemoData.ties, quantity: "1", job: "JB19999", recipient: "Jack Li")
    XCTAssertNil(error(snapshot, noIssue, at: now))
  }

  func testReceiptDoesNotNeedAJob() {
    let snapshot = DemoData.snapshot()
    let receipt = draft(type: .receipt, quantity: "2", job: "", recipient: "")
    XCTAssertNil(error(snapshot, receipt, at: now))
  }

  func testWholeNumbersAndDecimals() {
    let snapshot = DemoData.snapshot()
    let piece = draft(type: .receipt, quantity: "2.5", job: "", recipient: "")
    XCTAssertEqual(error(snapshot, piece, at: now)?["quantity"], "piece only accepts whole numbers.")

    let metre = draft(type: .receipt, materialId: DemoData.duct, quantity: "2.5", job: "", recipient: "")
    XCTAssertNil(error(snapshot, metre, at: now))
  }

  func testDuplicateWithinSecondsIsRejected() {
    var snapshot = DemoData.snapshot()
    let first = draft(type: .issue, quantity: "1", job: "JB15001", recipient: "Sam Sun", notes: "same")
    guard case .success(let posted) = WarehouseRules.post(snapshot, draft: first, id: "dup-1", at: now) else {
      return XCTFail("first post")
    }
    snapshot = posted.snapshot
    XCTAssertNotNil(error(snapshot, first, at: now.addingTimeInterval(5)))
    XCTAssertNil(error(snapshot, first, at: now.addingTimeInterval(31)))
  }

  func testOperatorDefaultsToJackLi() {
    let employees = [
      Employee(id: "1", name: "Sam Sun", active: true, sortOrder: 0),
      Employee(id: "2", name: "Jack Li", active: true, sortOrder: 5),
    ]
    XCTAssertEqual(WarehouseRules.defaultOperator(employees: employees), "Jack Li")
    XCTAssertEqual(WarehouseRules.defaultOperator(employees: []), "Jack Li")
    let snapshot = DemoData.snapshot()
    XCTAssertEqual(snapshot.lastOperator, "Sam Sun")
    XCTAssertEqual(WarehouseRules.defaultOperator(employees: snapshot.employees), "Jack Li")
  }

  func testPostLeavesNamesPricesShelvesAndPastMovements() {
    let snapshot = DemoData.snapshot()
    let draft = draft(type: .issue, quantity: "1", job: "JB15002", recipient: "Lawrence Lao")
    guard case .success(let posted) = WarehouseRules.post(snapshot, draft: draft, id: "new-1", at: now) else {
      return XCTFail("post")
    }
    XCTAssertEqual(posted.snapshot.materials, snapshot.materials)
    XCTAssertEqual(posted.snapshot.offers, snapshot.offers)
    XCTAssertEqual(posted.snapshot.placements, snapshot.placements)
    XCTAssertEqual(Array(posted.snapshot.movements.dropLast()), snapshot.movements)
    XCTAssertEqual(posted.movement.locationCode, "")
    XCTAssertNil(posted.movement.unitPriceExGst)
    XCTAssertEqual(posted.movement.supplierId, "")
    XCTAssertEqual(posted.movement.afterQty, 3)
  }

  func testReorderStatusOnlyForConsumablesUnderMinimum() {
    let rows = WarehouseRules.reorderSuggestions(DemoData.snapshot())
    XCTAssertEqual(rows.map(\.material.sku), ["CZ00021"])
    XCTAssertEqual(rows.first?.suggested, 16)
    XCTAssertFalse(WarehouseRules.productShowsReorderStatus())
  }

  func testSearchAndCategoryFilter() {
    let snapshot = DemoData.snapshot()
    let tape = WarehouseRules.filteredMaterials(snapshot, query: "48 cloth", categoryId: nil)
    XCTAssertEqual(tape.map(\.sku), ["CZ00021"])
    let consumables = WarehouseRules.filteredMaterials(snapshot, query: "", categoryId: DemoData.catConsumables).map(\.sku)
    XCTAssertEqual(consumables, ["CZ00021", "CZ00022", "CZ00023"])
    let duct = WarehouseRules.filteredMaterials(snapshot, query: "", categoryId: DemoData.catDuct).map(\.sku)
    XCTAssertEqual(duct, ["CZ01001"])
  }

  func testOrderTabs() {
    let orders = DemoData.snapshot().orders
    func pos(_ filter: OrderFilter) -> [String] {
      orders.filter { WarehouseRules.orderMatches($0, filter: filter) }.map(\.poNumber).sorted()
    }
    XCTAssertEqual(pos(.awaitingReply), ["PO15010"])
    XCTAssertEqual(pos(.chased), ["PO15011"])
    XCTAssertEqual(pos(.confirmed), ["PO15012"])
    XCTAssertEqual(pos(.partial), ["PO15013"])
    XCTAssertEqual(pos(.delivered), ["PO15014"])
    XCTAssertTrue(pos(.all).contains("PO15013"))
    XCTAssertTrue(pos(.confirmed).contains("PO15013") == false)
    XCTAssertTrue(pos(.chased).contains("PO15013") == false)
    XCTAssertTrue(pos(.awaitingReply).contains("PO15013") == false)
  }

  func testMovementPayloadOmitsPriceAndShelf() {
    let movement = Movement(
      id: "id",
      at: "2026-12-10T00:00:00Z",
      type: .issue,
      materialId: DemoData.tape,
      quantity: 1,
      beforeQty: 4,
      afterQty: 3,
      operatorName: "Jack Li",
      jobNumber: "JB13037",
      recipient: "Sam Sun",
      supplierId: "should-not-send",
      supplierCode: "CODE",
      unitPriceExGst: 8.5,
      reference: "",
      notes: "",
      locationCode: "A1-1",
      poNumber: "PO1"
    )
    let row = SupabasePayload.movementRow(movement)
    XCTAssertNil(row["supplier_id"])
    XCTAssertNil(row["supplier_code"])
    XCTAssertNil(row["unit_price_ex_gst"])
    XCTAssertNil(row["location_code"])
    XCTAssertNil(row["placement_qty"])
    XCTAssertEqual(row["placement_mode"] as? String, "none")
    XCTAssertEqual(row["job_number"] as? String, "JB13037")
    XCTAssertEqual(row["recipient"] as? String, "Sam Sun")
  }

  func testPoToolAndServiceDoNotDescribeStock() {
    let po = WarehouseRules.validatePoReceipt(WarehouseRules.PoDraft(
      poNumber: "PO14931",
      supplierId: "",
      jobNumber: "JB13037",
      siteAddress: "",
      receivedOn: "2026-12-02",
      orderedBy: "Jack Li",
      operatorName: "Jack Li",
      items: "Tape",
      slipNote: "",
      location: "A1-1"
    ))
    guard case .success(let value) = po else { return XCTFail("po") }
    XCTAssertEqual(value.location, "A1-1")

    let tool = WarehouseRules.validateTool(WarehouseRules.ToolDraft(
      toolName: "",
      employeeId: DemoData.sam,
      job: "",
      note: "",
      operatorName: "Jack Li"
    ))
    XCTAssertEqual(toolError(tool, "toolName"), "Enter the tool.")

    let service = WarehouseRules.validateService(WarehouseRules.ServiceDraft(
      poNumber: "PO16001",
      manufacturer: "Daikin Australia",
      otherManufacturer: "",
      receivedOn: "2026-12-06",
      job: "JB13037",
      receivedBy: "Jack Li",
      notes: "",
      lines: [WarehouseRules.ServiceLineDraft(partName: "Fan motor", partNumber: "DK-100", quantity: "1")]
    ))
    guard case .success = service else { return XCTFail("service") }
  }

  private var now: Date { Date(timeIntervalSince1970: 1_765_324_800) }

  private func draft(
    type: MovementType,
    materialId: String = DemoData.tape,
    quantity: String,
    job: String,
    recipient: String,
    notes: String = ""
  ) -> MovementDraft {
    MovementDraft(
      type: type,
      materialId: materialId,
      quantity: quantity,
      operatorName: "Jack Li",
      jobNumber: job,
      recipient: recipient,
      reference: "",
      notes: notes
    )
  }

  private func error(_ snapshot: Snapshot, _ draft: MovementDraft, at: Date) -> [String: String]? {
    switch WarehouseRules.validateMovement(snapshot, draft: draft, at: at) {
    case .success:
      return nil
    case .failure(let errors):
      return errors
    }
  }

  private func toolError(_ result: Result<WarehouseRules.ToolDraft, [String: String]>, _ key: String) -> String? {
    if case .failure(let errors) = result { return errors[key] }
    return nil
  }
}

@MainActor
final class SupabaseGuardTests: XCTestCase {
  func testProductionRequestsAreNotSent() async {
    let http = SupabaseHTTP(config: .production, transport: { _ in
      XCTFail("The production database was contacted")
      throw WarehouseError.productionBlocked
    }
    let movement = Movement(
      id: "id",
      at: "2026-12-10T00:00:00Z",
      type: .receipt,
      materialId: DemoData.tape,
      quantity: 1,
      beforeQty: 0,
      afterQty: 1,
      operatorName: "Jack Li",
      jobNumber: "",
      recipient: "",
      supplierId: "",
      supplierCode: "",
      unitPriceExGst: nil,
      reference: "",
      notes: "",
      locationCode: "",
      poNumber: ""
    )
    do {
      try await http.insertMovement(movement)
      XCTFail("expected the production guard")
    } catch WarehouseError.productionBlocked {
      XCTAssertTrue(SupabaseGuard.blocksProduction)
    } catch {
      XCTFail("unexpected error \(error)")
    }
  }

  func testMockPostDoesNotTouchTheMap() async throws {
    let mock = MockWarehouse.screenshot()
    let before = try await mock.load()
    let draft = MovementDraft(
      type: .receipt,
      materialId: DemoData.alu,
      quantity: "3",
      operatorName: "Jack Li",
      jobNumber: "",
      recipient: "",
      reference: "",
      notes: ""
    )
    guard case .success(let posted) = WarehouseRules.post(before, draft: draft, id: "mock-1", at: Date(timeIntervalSince1970: 1_765_324_800)) else {
      return XCTFail("post")
    }
    try await mock.insertMovement(posted.movement)
    let after = try await mock.load()
    XCTAssertEqual(after.placements, before.placements)
    XCTAssertEqual(after.materials, before.materials)
    XCTAssertEqual(after.offers, before.offers)
    XCTAssertEqual(after.movements.count, before.movements.count + 1)
  }
}
