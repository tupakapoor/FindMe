import CoreBluetooth
import ExpoModulesCore
import UIKit

private let serviceUUID = CBUUID(string: "0000B01E-0000-1000-8000-00805F9B34FB")
private let manufacturerId: UInt16 = 0xB01E

private struct PeerEntry {
  let id: String
  let displayName: String
  var lastSeenMs: TimeInterval
  var rssi: Int
}

private protocol FindmeBleDelegate: AnyObject {
  func bleDidUpdateCentralState(_ state: CBManagerState)
  func bleDidUpdatePeripheralState(_ state: CBManagerState)
  func bleDidDiscoverPeer(id: String, displayName: String, rssi: Int)
}

private final class BleCoordinator: NSObject, CBCentralManagerDelegate, CBPeripheralManagerDelegate {
  weak var delegate: FindmeBleDelegate?

  private(set) var centralManager: CBCentralManager!
  private(set) var peripheralManager: CBPeripheralManager!

  override init() {
    super.init()
    centralManager = CBCentralManager(delegate: self, queue: nil)
    peripheralManager = CBPeripheralManager(delegate: self, queue: nil)
  }

  func startScanning() {
    guard centralManager.state == .poweredOn else { return }
    centralManager.scanForPeripherals(
      withServices: [serviceUUID],
      options: [CBCentralManagerScanOptionAllowDuplicatesKey: true]
    )
  }

  func stopScanning() {
    centralManager.stopScan()
  }

  func startAdvertising(displayName: String) {
    guard peripheralManager.state == .poweredOn else { return }

    let nameData = Data(displayName.utf8.prefix(20))
    var manufacturerPayload = Data()
    manufacturerPayload.append(UInt8(manufacturerId & 0xFF))
    manufacturerPayload.append(UInt8((manufacturerId >> 8) & 0xFF))
    manufacturerPayload.append(nameData)

    let advertisement: [String: Any] = [
      CBAdvertisementDataServiceUUIDsKey: [serviceUUID],
      CBAdvertisementDataServiceDataKey: [serviceUUID: nameData],
      CBAdvertisementDataManufacturerDataKey: manufacturerPayload,
    ]

    peripheralManager.startAdvertising(advertisement)
  }

  func stopAdvertising() {
    peripheralManager.stopAdvertising()
  }

  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    delegate?.bleDidUpdateCentralState(central.state)
  }

  func centralManager(
    _ central: CBCentralManager,
    didDiscover peripheral: CBPeripheral,
    advertisementData: [String: Any],
    rssi RSSI: NSNumber
  ) {
    let peerName = parseDisplayName(from: advertisementData) ?? "Nearby user"
    delegate?.bleDidDiscoverPeer(
      id: peripheral.identifier.uuidString,
      displayName: peerName,
      rssi: RSSI.intValue
    )
  }

  func peripheralManagerDidUpdateState(_ peripheral: CBPeripheralManager) {
    delegate?.bleDidUpdatePeripheralState(peripheral.state)
  }
}

private func parseDisplayName(from advertisementData: [String: Any]) -> String? {
  if let serviceData = advertisementData[CBAdvertisementDataServiceDataKey] as? [CBUUID: Data],
     let payload = serviceData[serviceUUID],
     let name = String(data: payload, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines),
     !name.isEmpty {
    return name
  }

  if let manufacturerData = advertisementData[CBAdvertisementDataManufacturerDataKey] as? Data,
     manufacturerData.count > 2 {
    let companyId = UInt16(manufacturerData[0]) | (UInt16(manufacturerData[1]) << 8)
    if companyId == manufacturerId,
       let name = String(data: manufacturerData.dropFirst(2), encoding: .utf8)?
         .trimmingCharacters(in: .whitespacesAndNewlines),
       !name.isEmpty {
      return name
    }
  }

  if let localName = advertisementData[CBAdvertisementDataLocalNameKey] as? String,
     !localName.isEmpty {
    return localName
  }

  return nil
}

public class FindmeRangingModule: Module {
  private var bleCoordinator: BleCoordinator?
  private var isVisibleMode = false
  private var displayName = "FindMe User"
  private var seenPeers: [String: PeerEntry] = [:]
  private var rssiSmoothed: [String: Double] = [:]
  private var watchdogTimer: Timer?

  public func definition() -> ModuleDefinition {
    Name("FindmeRanging")

    Events(
      "onStatusChange",
      "onPeerFound",
      "onPeerLost",
      "onRangingUpdate",
      "onError"
    )

    AsyncFunction("getCapabilities") { () -> [String: Any] in
      return [
        "supportsCrossPlatform": true,
        "supportsDirection": true,
        "platform": "ios",
      ]
    }

    AsyncFunction("startVisible") { (displayName: String?) in
      try await self.startVisible(displayName: displayName)
    }

    AsyncFunction("stopVisible") {
      self.stopVisibleInternal()
    }

    Function("isVisible") {
      return self.isVisibleMode
    }

    OnDestroy {
      self.stopVisibleInternal()
    }
  }

  @MainActor
  private func startVisible(displayName: String?) async throws {
    guard !isVisibleMode else { return }

    self.displayName = (displayName?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty == false)
      ? String(displayName!.prefix(20))
      : String(UIDevice.current.name.prefix(20))

    isVisibleMode = true

    if bleCoordinator == nil {
      let coordinator = BleCoordinator()
      coordinator.delegate = self
      bleCoordinator = coordinator
    }

    bleCoordinator?.startScanning()
    bleCoordinator?.startAdvertising(displayName: self.displayName)
    startPeerWatchdog()

    sendEvent("onStatusChange", [
      "status": "searching",
      "message": "Looking for nearby FindMe users…",
    ])
  }

  private func stopVisibleInternal() {
    guard isVisibleMode else { return }
    isVisibleMode = false

    bleCoordinator?.stopScanning()
    bleCoordinator?.stopAdvertising()

    watchdogTimer?.invalidate()
    watchdogTimer = nil
    seenPeers.removeAll()
    rssiSmoothed.removeAll()

    sendEvent("onStatusChange", [
      "status": "idle",
      "message": "Tap the button to be found",
    ])
  }

  private func startPeerWatchdog() {
    watchdogTimer?.invalidate()
    watchdogTimer = Timer.scheduledTimer(withTimeInterval: 2.0, repeats: true) { [weak self] _ in
      self?.removeStalePeers()
    }
  }

  private func removeStalePeers() {
    guard isVisibleMode else { return }

    let now = Date().timeIntervalSince1970 * 1000
    let staleIds = seenPeers.filter { now - $0.value.lastSeenMs > 5000 }.map(\.key)

    for id in staleIds {
      seenPeers.removeValue(forKey: id)
      rssiSmoothed.removeValue(forKey: id)
      sendEvent("onPeerLost", ["peerId": id])
    }

    if !staleIds.isEmpty && seenPeers.isEmpty {
      sendEvent("onStatusChange", [
        "status": "searching",
        "message": "Looking for nearby FindMe users…",
      ])
    }
  }

  private func handleDiscoveredPeer(
    id: String,
    displayName: String,
    rssi: Int
  ) {
    guard isVisibleMode else { return }

    let now = Date().timeIntervalSince1970 * 1000
    let isNew = seenPeers[id] == nil

    if isNew {
      seenPeers[id] = PeerEntry(id: id, displayName: displayName, lastSeenMs: now, rssi: rssi)
      sendEvent("onPeerFound", ["id": id, "displayName": displayName])
      sendEvent("onStatusChange", [
        "status": "connected",
        "message": "Found \(displayName)",
      ])
    } else {
      seenPeers[id]?.lastSeenMs = now
      seenPeers[id]?.rssi = rssi
    }

    let smoothed = smoothRssi(id: id, rssi: rssi)
    let distance = estimateDistanceFromRssi(smoothed)

    sendEvent("onRangingUpdate", [
      "peerId": id,
      "displayName": displayName,
      "distanceMeters": distance,
      "azimuthDegrees": NSNull(),
      "signalStrength": normalizedSignal(smoothed),
      "source": "ble",
    ])
  }

  private func smoothRssi(id: String, rssi: Int) -> Double {
    let previous = rssiSmoothed[id]
    let next = previous.map { $0 * 0.7 + Double(rssi) * 0.3 } ?? Double(rssi)
    rssiSmoothed[id] = next
    return next
  }

  private func normalizedSignal(_ rssi: Double) -> Double {
    let clamped = min(max(rssi, -90.0), -40.0)
    return min(max((clamped + 90.0) / 50.0, 0.0), 1.0)
  }

  private func estimateDistanceFromRssi(_ rssi: Double) -> Double {
    let txPower = -59.0
    let pathLossExponent = 2.5
    let ratio = (txPower - rssi) / (10.0 * pathLossExponent)
    return min(max(pow(10.0, ratio), 0.3), 30.0)
  }

  private func handleBleState(_ state: CBManagerState, kind: String) {
    switch state {
    case .poweredOn:
      if kind == "central" {
        bleCoordinator?.startScanning()
      } else {
        bleCoordinator?.startAdvertising(displayName: displayName)
      }
    case .poweredOff:
      sendEvent("onError", ["message": "Please enable Bluetooth to find nearby users."])
    case .unauthorized:
      sendEvent("onError", ["message": "Bluetooth permission is required."])
    default:
      break
    }
  }
}

extension FindmeRangingModule: FindmeBleDelegate {
  func bleDidUpdateCentralState(_ state: CBManagerState) {
    handleBleState(state, kind: "central")
  }

  func bleDidUpdatePeripheralState(_ state: CBManagerState) {
    handleBleState(state, kind: "peripheral")
  }

  func bleDidDiscoverPeer(id: String, displayName: String, rssi: Int) {
    handleDiscoveredPeer(id: id, displayName: displayName, rssi: rssi)
  }
}
