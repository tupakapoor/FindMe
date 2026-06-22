package expo.modules.findmeranging

import android.Manifest
import android.bluetooth.BluetoothManager
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.BluetoothLeAdvertiser
import android.bluetooth.le.BluetoothLeScanner
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import android.util.Log
import androidx.core.content.ContextCompat
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID
import kotlin.math.pow

private const val TAG = "FindmeRanging"
private val SERVICE_UUID: UUID = UUID.fromString("0000b01e-0000-1000-8000-00805f9b34fb")
private const val MANUFACTURER_ID = 0xB01E

class FindmeRangingModule : Module() {
  private val handler = Handler(Looper.getMainLooper())

  private var isVisibleMode = false
  private var displayName: String = "FindMe User"
  private var bluetoothAdapter: android.bluetooth.BluetoothAdapter? = null
  private var advertiser: BluetoothLeAdvertiser? = null
  private var scanner: BluetoothLeScanner? = null

  private val seenPeers = mutableMapOf<String, PeerEntry>()
  private val rssiSmoothed = mutableMapOf<String, Double>()

  private data class PeerEntry(
    val id: String,
    val displayName: String,
    var lastSeenMs: Long,
    var rssi: Int,
  )

  override fun definition() = ModuleDefinition {
    Name("FindmeRanging")

    Events(
      "onStatusChange",
      "onPeerFound",
      "onPeerLost",
      "onRangingUpdate",
      "onError",
    )

    AsyncFunction("getCapabilities") {
      mapOf(
        "supportsCrossPlatform" to true,
        "supportsDirection" to true,
        "platform" to "android",
      )
    }

    AsyncFunction("startVisible") { name: String? ->
      startVisible(name)
    }

    AsyncFunction("stopVisible") {
      stopVisibleInternal()
    }

    Function("isVisible") {
      isVisibleMode
    }

    OnDestroy {
      stopVisibleInternal()
    }
  }

  private fun startVisible(name: String?) {
    if (isVisibleMode) return

    val context = appContext.reactContext
      ?: throw CodedException("React context unavailable")

    if (!hasBlePermissions(context)) {
      sendEvent("onError", mapOf("message" to "Bluetooth permissions are required."))
      throw CodedException("Missing Bluetooth permissions")
    }

    displayName = name?.trim()?.takeIf { it.isNotEmpty() }?.take(20) ?: Build.MODEL.take(20)
    isVisibleMode = true

    val bluetoothManager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
    bluetoothAdapter = bluetoothManager.adapter

    if (bluetoothAdapter == null || !bluetoothAdapter!!.isEnabled) {
      sendEvent("onError", mapOf("message" to "Please enable Bluetooth to find nearby users."))
      throw CodedException("Bluetooth disabled")
    }

    startBleAdvertising()
    startBleScanning()
    startPeerWatchdog()

    sendEvent(
      "onStatusChange",
      mapOf(
        "status" to "searching",
        "message" to "Looking for nearby FindMe users…",
      ),
    )
  }

  private fun stopVisibleInternal() {
    if (!isVisibleMode) return
    isVisibleMode = false

    try {
      advertiser?.stopAdvertising(advertiseCallback)
    } catch (_: Exception) {
    }

    try {
      scanner?.stopScan(scanCallback)
    } catch (_: Exception) {
    }

    seenPeers.clear()
    rssiSmoothed.clear()

    sendEvent(
      "onStatusChange",
      mapOf(
        "status" to "idle",
        "message" to "Tap the button to be found",
      ),
    )
  }

  private fun hasBlePermissions(context: Context): Boolean {
    val required = mutableListOf(
      Manifest.permission.BLUETOOTH_SCAN,
      Manifest.permission.BLUETOOTH_CONNECT,
      Manifest.permission.BLUETOOTH_ADVERTISE,
    )
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
      required.add(Manifest.permission.ACCESS_FINE_LOCATION)
    }
    return required.all {
      ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED
    }
  }

  private fun startBleAdvertising() {
    val adapter = bluetoothAdapter ?: return
    advertiser = adapter.bluetoothLeAdvertiser ?: return

    val nameBytes = displayName.toByteArray(Charsets.UTF_8).take(20).toByteArray()

    val settings = AdvertiseSettings.Builder()
      .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
      .setConnectable(false)
      .setTimeout(0)
      .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH)
      .build()

    val data = AdvertiseData.Builder()
      .addServiceUuid(ParcelUuid(SERVICE_UUID))
      .addServiceData(ParcelUuid(SERVICE_UUID), nameBytes)
      .addManufacturerData(MANUFACTURER_ID, nameBytes)
      .setIncludeDeviceName(false)
      .build()

    advertiser?.startAdvertising(settings, data, advertiseCallback)
  }

  private val advertiseCallback = object : AdvertiseCallback() {
    override fun onStartFailure(errorCode: Int) {
      Log.w(TAG, "Advertise failed: $errorCode")
      sendEvent("onError", mapOf("message" to "Could not advertise. Error code $errorCode"))
    }
  }

  private fun startBleScanning() {
    val adapter = bluetoothAdapter ?: return
    scanner = adapter.bluetoothLeScanner ?: return

    val filter = ScanFilter.Builder()
      .setServiceUuid(ParcelUuid(SERVICE_UUID))
      .build()

    val settings = ScanSettings.Builder()
      .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
      .build()

    scanner?.startScan(listOf(filter), settings, scanCallback)
  }

  private val scanCallback = object : ScanCallback() {
    override fun onScanResult(callbackType: Int, result: ScanResult) {
      handleScanResult(result)
    }

    override fun onBatchScanResults(results: MutableList<ScanResult>) {
      results.forEach { handleScanResult(it) }
    }
  }

  private fun handleScanResult(result: ScanResult) {
    if (!isVisibleMode) return

    val device = result.device ?: return
    val address = device.address ?: return
    val rssi = result.rssi
    val peerName = parseDisplayName(result) ?: "Nearby user"

    val now = System.currentTimeMillis()
    val existing = seenPeers[address]

    if (existing == null) {
      seenPeers[address] = PeerEntry(address, peerName, now, rssi)
      sendEvent("onPeerFound", mapOf("id" to address, "displayName" to peerName))
      sendEvent("onStatusChange", mapOf("status" to "connected", "message" to "Found $peerName"))
    } else {
      existing.lastSeenMs = now
      existing.rssi = rssi
    }

    val smoothed = smoothRssi(address, rssi)
    val distance = estimateDistanceFromRssi(smoothed)

    sendEvent(
      "onRangingUpdate",
      mapOf(
        "peerId" to address,
        "displayName" to peerName,
        "distanceMeters" to distance,
        "azimuthDegrees" to null,
        "signalStrength" to normalizedSignal(smoothed),
        "source" to "ble",
      ),
    )
  }

  private fun parseDisplayName(result: ScanResult): String? {
    val record = result.scanRecord ?: return null

    record.getServiceData(ParcelUuid(SERVICE_UUID))?.toString(Charsets.UTF_8)
      ?.trim()
      ?.takeIf { it.isNotEmpty() }
      ?.let { return it }

    record.getManufacturerSpecificData(MANUFACTURER_ID)
      ?.toString(Charsets.UTF_8)
      ?.trim()
      ?.takeIf { it.isNotEmpty() }
      ?.let { return it }

    return deviceNameOrNull(result)
  }

  private fun deviceNameOrNull(result: ScanResult): String? {
    return result.device.name?.trim()?.takeIf { it.isNotEmpty() }
  }

  private fun smoothRssi(id: String, rssi: Int): Double {
    val previous = rssiSmoothed[id]
    val next = if (previous == null) rssi.toDouble() else previous * 0.7 + rssi * 0.3
    rssiSmoothed[id] = next
    return next
  }

  private fun normalizedSignal(rssi: Double): Double {
    val clamped = rssi.coerceIn(-90.0, -40.0)
    return ((clamped + 90.0) / 50.0).coerceIn(0.0, 1.0)
  }

  private fun estimateDistanceFromRssi(rssi: Double): Double {
    val txPower = -59.0
    val n = 2.5
    val ratio = (txPower - rssi) / (10.0 * n)
    return 10.0.pow(ratio).coerceIn(0.3, 30.0)
  }

  private fun startPeerWatchdog() {
    handler.post(object : Runnable {
      override fun run() {
        if (!isVisibleMode) return

        val now = System.currentTimeMillis()
        val stale = seenPeers.filterValues { now - it.lastSeenMs > 5000L }.keys.toList()
        stale.forEach { id ->
          seenPeers.remove(id)
          rssiSmoothed.remove(id)
          sendEvent("onPeerLost", mapOf("peerId" to id))
        }

        if (stale.isNotEmpty() && seenPeers.isEmpty()) {
          sendEvent(
            "onStatusChange",
            mapOf(
              "status" to "searching",
              "message" to "Looking for nearby FindMe users…",
            ),
          )
        }

        handler.postDelayed(this, 2000L)
      }
    })
  }
}
