import SwiftUI

@main
struct CoolzoneWarehouseApp: App {
  @State private var session = AppBootstrap.make()

  var body: some Scene {
    WindowGroup {
      RootView()
        .environment(session)
        .tint(Theme.accent)
    }
  }
}
