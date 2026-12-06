/**
 * Config plugin: pantalla d'Android Auto per a PumpDown (Car App Library, categoria POI).
 *
 * Afegeix:
 *  - dependència androidx.car.app:app
 *  - servei CarAppService + metadades al manifest
 *  - res/xml/automotive_app_desc.xml
 *  - codi Kotlin (servei, sessió i pantalla) que llegeix el resum del widget
 *    ('benzinera:widget:v1' a AsyncStorage → SQLite RKStorage) i mostra les més barates
 *    en una llista amb mapa. Tocar-ne una obre la navegació (Google Maps / Waze).
 *
 * Mai s'edita android/ a mà: tot es genera aquí (Continuous Native Generation).
 */
const { withAndroidManifest, withAppBuildGradle, withDangerousMod, AndroidConfig } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const CAR_APP_VERSION = '1.7.0';

function kotlinFiles(pkg) {
  const service = `package ${pkg}.car

import androidx.car.app.CarAppService
import androidx.car.app.Session
import androidx.car.app.validation.HostValidator

class PumpCarAppService : CarAppService() {
  // App instal·lada fora de Play: s'accepten tots els amfitrions (Android Auto amb «fonts desconegudes»)
  override fun createHostValidator(): HostValidator = HostValidator.ALLOW_ALL_HOSTS_VALIDATOR

  @Suppress("DEPRECATION")
  override fun onCreateSession(): Session = PumpSession()
}
`;
  const session = `package ${pkg}.car

import android.content.Intent
import androidx.car.app.Screen
import androidx.car.app.Session

class PumpSession : Session() {
  override fun onCreateScreen(intent: Intent): Screen = PumpScreen(carContext)
}
`;
  const screen = `package ${pkg}.car

import android.content.Context
import android.content.Intent
import android.database.sqlite.SQLiteDatabase
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.car.app.CarContext
import androidx.car.app.Screen
import androidx.car.app.model.Action
import androidx.car.app.model.ActionStrip
import androidx.car.app.model.CarColor
import androidx.car.app.model.CarLocation
import androidx.car.app.model.ItemList
import androidx.car.app.model.Metadata
import androidx.car.app.model.Place
import androidx.car.app.model.PlaceListMapTemplate
import androidx.car.app.model.PlaceMarker
import androidx.car.app.model.Row
import androidx.car.app.model.Template
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import org.json.JSONObject
import java.util.Locale

/** Les benzineres més barates a prop (del resum que desa l'app / el widget), amb mapa. */
class PumpScreen(carContext: CarContext) : Screen(carContext) {
  private val handler = Handler(Looper.getMainLooper())
  private val tick = object : Runnable {
    override fun run() {
      invalidate()
      handler.postDelayed(this, 60_000L)
    }
  }

  init {
    lifecycle.addObserver(object : DefaultLifecycleObserver {
      override fun onStart(owner: LifecycleOwner) { handler.postDelayed(tick, 60_000L) }
      override fun onStop(owner: LifecycleOwner) { handler.removeCallbacks(tick) }
    })
  }

  private fun readSnapshot(ctx: Context): JSONObject? {
    return try {
      val f = ctx.getDatabasePath("RKStorage")
      if (!f.exists()) return null
      SQLiteDatabase.openDatabase(f.path, null, SQLiteDatabase.OPEN_READONLY).use { db ->
        db.rawQuery("SELECT value FROM catalystLocalStorage WHERE key = ?", arrayOf("benzinera:widget:v1")).use { c ->
          if (c.moveToFirst()) JSONObject(c.getString(0)) else null
        }
      }
    } catch (e: Exception) {
      null
    }
  }

  private fun price(p: Double) = String.format(Locale.US, "%.3f", p).replace('.', ',')
  private fun km(d: Double) = String.format(Locale.US, "%.1f", d).replace('.', ',') + " km"
  private fun title(s: String) = s.lowercase(Locale.ROOT).split(" ").joinToString(" ") { w ->
    w.replaceFirstChar { if (it.isLowerCase()) it.titlecase(Locale.ROOT) else it.toString() }
  }

  private fun ago(ts: Long): String {
    val min = ((System.currentTimeMillis() - ts) / 60000L).toInt()
    return when {
      min < 1 -> "ara mateix"
      min < 60 -> "fa $min min"
      min < 60 * 24 -> "fa \${min / 60} h"
      else -> "fa \${min / 1440} dies"
    }
  }

  private fun navigate(lat: Double, lon: Double, label: String) {
    val uri = Uri.parse("geo:0,0?q=$lat,$lon(" + Uri.encode(label) + ")")
    try {
      carContext.startCarApp(Intent(CarContext.ACTION_NAVIGATE, uri))
    } catch (e: Exception) {
      // cap app de navegació disponible al cotxe
    }
  }

  override fun onGetTemplate(): Template {
    val snap = readSnapshot(carContext)
    val list = ItemList.Builder()
    val fuel = snap?.optString("fuelShort", "") ?: ""
    val top = snap?.optJSONArray("top")
    val favIds = HashSet<String>()
    snap?.optJSONArray("favorites")?.let { for (i in 0 until it.length()) favIds.add(it.optString(i)) }

    if (top == null || top.length() == 0) {
      list.setNoItemsMessage("Obre PumpDown al mòbil per carregar els preus de la teva zona.")
    } else {
      val n = minOf(top.length(), 6)
      for (i in 0 until n) {
        val s = top.getJSONObject(i)
        val lat = s.optDouble("lat")
        val lon = s.optDouble("lon")
        val name = title(s.optString("name"))
        val p = s.optDouble("price")
        val marker = PlaceMarker.Builder()
          .setLabel((i + 1).toString()) // etiqueta curta (número de posició); el preu va a la fila
          .setColor(if (i == 0) CarColor.GREEN else CarColor.BLUE)
          .build()
        val place = Place.Builder(CarLocation.create(lat, lon)).setMarker(marker).build()
        val fav = if (favIds.contains(s.optString("id"))) "★ " else ""
        list.addItem(
          Row.Builder()
            .setTitle(fav + name)
            .addText(price(p) + " €/l · " + km(s.optDouble("distKm")))
            .setMetadata(Metadata.Builder().setPlace(place).build())
            .setOnClickListener { navigate(lat, lon, name) }
            .build()
        )
      }
    }

    val subtitle = if (snap != null) " · " + ago(snap.optLong("updatedAt")) else ""
    return PlaceListMapTemplate.Builder()
      .setTitle("Més barates" + (if (fuel.isNotEmpty()) " · $fuel" else "") + subtitle)
      .setHeaderAction(Action.APP_ICON)
      .setItemList(list.build())
      .setActionStrip(
        ActionStrip.Builder()
          .addAction(Action.Builder().setTitle("Actualitza").setOnClickListener { invalidate() }.build())
          .build()
      )
      .build()
  }
}
`;
  return { 'PumpCarAppService.kt': service, 'PumpSession.kt': session, 'PumpScreen.kt': screen };
}

const DESC_XML = `<?xml version="1.0" encoding="utf-8"?>
<automotiveApp>
  <uses name="template" />
</automotiveApp>
`;

function withCarManifest(config) {
  return withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    app.service = (app.service || []).filter((s) => s.$['android:name'] !== '.car.PumpCarAppService');
    app.service.push({
      $: { 'android:name': '.car.PumpCarAppService', 'android:exported': 'true' },
      'intent-filter': [
        {
          action: [{ $: { 'android:name': 'androidx.car.app.CarAppService' } }],
          category: [{ $: { 'android:name': 'androidx.car.app.category.POI' } }],
        },
      ],
    });
    app['meta-data'] = (app['meta-data'] || []).filter(
      (m) => !['com.google.android.gms.car.application', 'androidx.car.app.minCarApiLevel'].includes(m.$['android:name']),
    );
    app['meta-data'].push(
      { $: { 'android:name': 'com.google.android.gms.car.application', 'android:resource': '@xml/automotive_app_desc' } },
      { $: { 'android:name': 'androidx.car.app.minCarApiLevel', 'android:value': '1' } },
    );
    return c;
  });
}

function withCarGradle(config) {
  return withAppBuildGradle(config, (c) => {
    const dep = `implementation("androidx.car.app:app:${CAR_APP_VERSION}")`;
    if (!c.modResults.contents.includes('androidx.car.app:app:')) {
      c.modResults.contents = c.modResults.contents.replace(/dependencies\s*\{/, (m) => `${m}\n    ${dep}`);
    }
    return c;
  });
}

function withCarFiles(config) {
  return withDangerousMod(config, [
    'android',
    async (c) => {
      const pkg = c.android && c.android.package;
      if (!pkg) throw new Error('withAndroidAuto: cal android.package a app.json');
      const root = c.modRequest.platformProjectRoot;
      const javaDir = path.join(root, 'app', 'src', 'main', 'java', ...pkg.split('.'), 'car');
      fs.mkdirSync(javaDir, { recursive: true });
      for (const [name, body] of Object.entries(kotlinFiles(pkg))) fs.writeFileSync(path.join(javaDir, name), body);
      const xmlDir = path.join(root, 'app', 'src', 'main', 'res', 'xml');
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.writeFileSync(path.join(xmlDir, 'automotive_app_desc.xml'), DESC_XML);
      return c;
    },
  ]);
}

module.exports = function withAndroidAuto(config) {
  return withCarFiles(withCarGradle(withCarManifest(config)));
};
