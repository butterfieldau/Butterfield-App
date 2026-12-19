import ExpoModulesCore
import UIKit

/// Lightweight invisible view attached to the active UIWindow to receive live
/// UIKit trait and layout updates (display transitions, fold pose changes,
/// rotation, and Split View resizing) without interfering with touch handling.
private final class DuoTraitObserverView: UIView {
  var onChange: (() -> Void)?
  private var lastSize: CGSize = .zero

  override init(frame: CGRect) {
    super.init(frame: frame)
    isUserInteractionEnabled = false
    isHidden = true
    autoresizingMask = [.flexibleWidth, .flexibleHeight]

    if #available(iOS 17.0, *) {
      registerForTraitChanges([
        UITraitHorizontalSizeClass.self,
        UITraitVerticalSizeClass.self,
      ]) { (self: DuoTraitObserverView, _: UITraitCollection) in
        self.onChange?()
      }
    }
  }

  required init?(coder: NSCoder) {
    fatalError("init(coder:) has not been implemented")
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    let currentSize = window?.bounds.size ?? bounds.size
    if currentSize != lastSize {
      lastSize = currentSize
      onChange?()
    }
  }

  @available(iOS, deprecated: 17.0)
  override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
    super.traitCollectionDidChange(previousTraitCollection)
    if #unavailable(iOS 17.0) {
      if traitCollection.horizontalSizeClass != previousTraitCollection?.horizontalSizeClass ||
         traitCollection.verticalSizeClass != previousTraitCollection?.verticalSizeClass {
        onChange?()
      }
    }
  }
}

public final class ButterfieldIphoneDuoModule: Module {
  private var observers: [NSObjectProtocol] = []
  private weak var traitObserverView: DuoTraitObserverView?
  private var lastEmittedSignature: String = ""

  public func definition() -> ModuleDefinition {
    Name("ButterfieldIphoneDuo")

    Events("onGeometryChange")

    Function("getCurrentGeometry") { () -> [String: Any] in
      return self.readGeometryOnMain()
    }

    OnStartObserving {
      DispatchQueue.main.async {
        self.startObserving()
      }
    }

    OnStopObserving {
      DispatchQueue.main.async {
        self.stopObserving()
      }
    }
  }

  private func startObserving() {
    stopObserving()

    let center = NotificationCenter.default
    let notifyHandler: (Notification) -> Void = { [weak self] _ in
      self?.attachTraitObserverIfNeeded()
      self?.emitIfChanged()
    }

    observers.append(
      center.addObserver(
        forName: UIDevice.orientationDidChangeNotification,
        object: nil,
        queue: .main,
        using: notifyHandler
      )
    )
    observers.append(
      center.addObserver(
        forName: UIScene.didActivateNotification,
        object: nil,
        queue: .main,
        using: notifyHandler
      )
    )
    observers.append(
      center.addObserver(
        forName: UIApplication.didBecomeActiveNotification,
        object: nil,
        queue: .main,
        using: notifyHandler
      )
    )

    attachTraitObserverIfNeeded()
    emitIfChanged()
  }

  private func stopObserving() {
    let center = NotificationCenter.default
    for obs in observers {
      center.removeObserver(obs)
    }
    observers.removeAll()
    traitObserverView?.removeFromSuperview()
    traitObserverView = nil
    lastEmittedSignature = ""
  }

  private func attachTraitObserverIfNeeded() {
    guard let window = activeKeyWindow() else { return }
    if let existing = traitObserverView, existing.window === window {
      return
    }
    traitObserverView?.removeFromSuperview()
    let observer = DuoTraitObserverView(frame: window.bounds)
    observer.onChange = { [weak self] in
      self?.emitIfChanged()
    }
    window.addSubview(observer)
    traitObserverView = observer
  }

  private func emitIfChanged() {
    let payload = buildGeometryPayload()
    let signature: String
    if let data = try? JSONSerialization.data(withJSONObject: payload, options: [.sortedKeys]),
       let json = String(data: data, encoding: .utf8) {
      signature = json
    } else {
      signature = "\(payload["windowWidth"] ?? 0):\(payload["windowHeight"] ?? 0):\(payload["horizontalSizeClass"] ?? ""):\(payload["verticalSizeClass"] ?? ""):\(payload["foldAxis"] ?? ""):\(payload["verticalBarEdge"] ?? ""):\(payload["isMultitasking"] ?? false)"
    }
    if signature != lastEmittedSignature {
      lastEmittedSignature = signature
      sendEvent("onGeometryChange", payload)
    }
  }

  private func readGeometryOnMain() -> [String: Any] {
    if Thread.isMainThread {
      return buildGeometryPayload()
    }
    return DispatchQueue.main.sync {
      return buildGeometryPayload()
    }
  }

  private func activeKeyWindow() -> UIWindow? {
    let scenes = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
    let activeScene = scenes.first(where: { $0.activationState == .foregroundActive })
      ?? scenes.first(where: { $0.activationState == .foregroundInactive })
      ?? scenes.first
    if let key = activeScene?.windows.first(where: { $0.isKeyWindow }) {
      return key
    }
    return activeScene?.windows.first
  }

  private func sizeClassString(_ sizeClass: UIUserInterfaceSizeClass) -> String {
    switch sizeClass {
    case .compact:
      return "compact"
    case .regular:
      return "regular"
    case .unspecified:
      fallthrough
    @unknown default:
      return "unspecified"
    }
  }

  private func rectDictionary(_ rect: CGRect) -> [String: Double] {
    return [
      "x": Double(rect.origin.x),
      "y": Double(rect.origin.y),
      "width": Double(rect.size.width),
      "height": Double(rect.size.height),
    ]
  }

  /// Runtime-guarded probe for iPhone Duo SDK reserved regions (fold division and
  /// camera occlusions) and vertical-bar edge traits. Because these selectors may
  /// only exist on newer iOS / iPhone Duo SDKs, we inspect via Objective-C runtime
  /// checks so compilation always succeeds on current and future Xcode toolchains.
  private func probeDuoReservedGeometry(window: UIWindow?) -> (
    sdkSupported: Bool,
    foldRect: CGRect?,
    foldAxis: String,
    cameraOcclusionRects: [CGRect],
    verticalBarEdge: String
  ) {
    var sdkSupported = false
    var foldRect: CGRect? = nil
    var cameraRects: [CGRect] = []
    var verticalBarEdge = "none"

    guard let window = window else {
      return (false, nil, "none", [], "none")
    }

    // 1. Probe vertical bar edge trait on UITraitCollection if exposed by the SDK.
    let traitCollection = window.traitCollection
    let verticalBarSelectors = [
      "verticalBarEdge",
      "preferredVerticalBarEdge",
      "displayVerticalBarEdge",
    ]
    for name in verticalBarSelectors {
      let sel = NSSelectorFromString(name)
      if traitCollection.responds(to: sel), let raw = traitCollection.value(forKey: name) {
        sdkSupported = true
        if let intVal = raw as? Int {
          switch intVal {
          case 1: verticalBarEdge = "leading"
          case 2: verticalBarEdge = "trailing"
          default: verticalBarEdge = "none"
          }
        } else if let strVal = raw as? String {
          let lower = strVal.lowercased()
          if lower.contains("lead") || lower.contains("left") {
            verticalBarEdge = "leading"
          } else if lower.contains("trail") || lower.contains("right") {
            verticalBarEdge = "trailing"
          }
        }
        break
      }
    }

    // 2. Probe reserved region collections on window / windowScene / screen.
    let targets: [NSObject] = [
      window,
      window.windowScene,
      window.windowScene?.screen,
    ].compactMap { $0 }

    let reservedRegionSelectors = [
      "reservedRegions",
      "hardwareReservedRegions",
      "displayReservedRegions",
    ]

    for target in targets {
      for selName in reservedRegionSelectors {
        let sel = NSSelectorFromString(selName)
        guard target.responds(to: sel),
              let rawCollection = target.value(forKey: selName) as? [AnyObject] else {
          continue
        }
        sdkSupported = true
        for region in rawCollection {
          guard let rect = extractRect(from: region) else { continue }
          if rect.isEmpty || rect.isNull { continue }
          let kindText = extractRegionKind(from: region)
          if kindText.contains("fold") || kindText.contains("hinge") || kindText.contains("division") {
            foldRect = rect
          } else if kindText.contains("camera") || kindText.contains("occlusion") || kindText.contains("sensor") {
            cameraRects.append(rect)
          } else {
            // Heuristic classification when region metadata omits an explicit kind string:
            // A region spanning >= 60% of window width or height through the interior is a fold;
            // a smaller edge-adjacent cutout is a camera occlusion.
            let winW = window.bounds.width
            let winH = window.bounds.height
            let spansVertically = rect.height >= winH * 0.6 && rect.minX > winW * 0.15 && rect.maxX < winW * 0.85
            let spansHorizontally = rect.width >= winW * 0.6 && rect.minY > winH * 0.15 && rect.maxY < winH * 0.85
            if spansVertically || spansHorizontally {
              foldRect = rect
            } else {
              cameraRects.append(rect)
            }
          }
        }
        if foldRect != nil || !cameraRects.isEmpty {
          break
        }
      }
      if foldRect != nil || !cameraRects.isEmpty {
        break
      }
    }

    var foldAxis = "none"
    if let rect = foldRect {
      foldAxis = rect.height >= rect.width ? "vertical" : "horizontal"
    }

    return (sdkSupported, foldRect, foldAxis, cameraRects, verticalBarEdge)
  }

  private func extractRect(from object: AnyObject) -> CGRect? {
    if let value = object as? NSValue {
      return value.cgRectValue
    }
    let rectKeys = ["frame", "bounds", "rect", "layoutFrame"]
    for key in rectKeys {
      let sel = NSSelectorFromString(key)
      if object.responds(to: sel), let val = object.value(forKey: key) as? NSValue {
        return val.cgRectValue
      }
    }
    return nil
  }

  private func extractRegionKind(from object: AnyObject) -> String {
    let kindKeys = ["kind", "type", "identifier", "role"]
    for key in kindKeys {
      let sel = NSSelectorFromString(key)
      if object.responds(to: sel), let val = object.value(forKey: key) {
        return String(describing: val).lowercased()
      }
    }
    return String(describing: type(of: object)).lowercased()
  }

  private func buildGeometryPayload() -> [String: Any] {
    let window = activeKeyWindow()
    let bounds = window?.bounds ?? UIScreen.main.bounds
    let screenBounds = window?.windowScene?.screen.bounds ?? UIScreen.main.bounds
    let insets = window?.safeAreaInsets ?? .zero
    let traits = window?.traitCollection ?? UIScreen.main.traitCollection

    let probed = probeDuoReservedGeometry(window: window)
    let isMultitasking =
      bounds.width > 0 &&
      screenBounds.width > 0 &&
      (bounds.width < screenBounds.width - 12 || bounds.height < screenBounds.height - 12)

    var payload: [String: Any] = [
      "sdkSupported": probed.sdkSupported,
      "horizontalSizeClass": sizeClassString(traits.horizontalSizeClass),
      "verticalSizeClass": sizeClassString(traits.verticalSizeClass),
      "windowWidth": Double(bounds.width),
      "windowHeight": Double(bounds.height),
      "safeAreaInsets": [
        "top": Double(insets.top),
        "right": Double(insets.right),
        "bottom": Double(insets.bottom),
        "left": Double(insets.left),
      ],
      "foldAxis": probed.foldAxis,
      "cameraOcclusionRects": probed.cameraOcclusionRects.map { rectDictionary($0) },
      "verticalBarEdge": probed.verticalBarEdge,
      "isMultitasking": isMultitasking,
    ]

    if let fold = probed.foldRect {
      payload["foldRect"] = rectDictionary(fold)
    }

    return payload
  }
}
