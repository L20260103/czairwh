import SwiftUI

enum Theme {
  static let canvas = Color(red: 245 / 255, green: 245 / 255, blue: 247 / 255)
  static let accent = Color(red: 0 / 255, green: 113 / 255, blue: 227 / 255)
  static let ink = Color(red: 29 / 255, green: 29 / 255, blue: 31 / 255)
  static let secondary = Color(red: 110 / 255, green: 110 / 255, blue: 115 / 255)
  static let field = Color(red: 244 / 255, green: 244 / 255, blue: 246 / 255)
  static let danger = Color(red: 180 / 255, green: 32 / 255, blue: 32 / 255)
  static let hairline = Color.black.opacity(0.08)
}

struct PageTitle: View {
  var text: String
  var body: some View {
    Text(text)
      .font(.system(size: 34, weight: .bold))
      .foregroundStyle(Theme.ink)
      .frame(maxWidth: .infinity, alignment: .leading)
  }
}

struct Card<Content: View>: View {
  @ViewBuilder var content: Content
  var body: some View {
    content
      .padding(16)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(.white)
      .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
  }
}

struct Pill: View {
  var text: String
  var filled: Bool = false
  var body: some View {
    Text(text)
      .font(.caption.weight(.semibold))
      .padding(.horizontal, 10)
      .padding(.vertical, 5)
      .foregroundStyle(filled ? Color.white : Theme.accent)
      .background(filled ? Theme.accent : Theme.accent.opacity(0.12))
      .clipShape(Capsule())
  }
}

struct PrimaryButton: View {
  var title: String
  var action: () -> Void
  var body: some View {
    Button(action: action) {
      Text(title)
        .font(.body.weight(.semibold))
        .frame(maxWidth: .infinity, minHeight: 44)
    }
    .buttonStyle(.borderedProminent)
    .tint(Theme.accent)
  }
}

struct Field: View {
  var title: String
  @Binding var text: String
  var prompt: String = ""
  var error: String?
  var number: Bool = false

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(title)
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(Theme.ink)
      TextField(prompt, text: $text)
        .textInputAutocapitalization(number ? .never : .words)
        .autocorrectionDisabled()
        .keyboardType(number ? .decimalPad : .default)
        .padding(.horizontal, 12)
        .frame(minHeight: 44)
        .background(Theme.field)
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
      if let error {
        Text(error)
          .font(.footnote)
          .foregroundStyle(Theme.danger)
      }
    }
  }
}

struct SearchBox: View {
  @Binding var text: String
  var prompt: String
  var body: some View {
    HStack(spacing: 8) {
      Image(systemName: "magnifyingglass")
        .foregroundStyle(Theme.secondary)
      TextField(prompt, text: $text)
        .textInputAutocapitalization(.never)
        .autocorrectionDisabled()
    }
    .padding(.horizontal, 12)
    .frame(minHeight: 44)
    .background(.white)
    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
  }
}

struct ErrorLine: View {
  var text: String?
  var body: some View {
    if let text, !text.isEmpty {
      Text(text)
        .font(.footnote)
        .foregroundStyle(Theme.danger)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}
