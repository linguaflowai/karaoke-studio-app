const {
  withMainActivity,
  withMainApplication,
} = require('expo/config-plugins');

const withCrashLogger = (config) => {
  // 1. MainApplication.onCreate() absichern & Crash in Datei speichern
  config = withMainApplication(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    if (!contents.includes('startup_crash.txt')) {
      contents = contents.replace(
        /super\.onCreate\(\)/,
        `try {
      super.onCreate()
    } catch (t: Throwable) {
      val sw = java.io.StringWriter()
      t.printStackTrace(java.io.PrintWriter(sw))
      java.io.File(filesDir, "startup_crash.txt").writeText(sw.toString())
    }`
      );
      modConfig.modResults.contents = contents;
    }

    return modConfig;
  });

  // 2. MainActivity.onCreate() zeigt gespeicherte oder laufende Crashes an
  config = withMainActivity(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    if (!contents.includes('startup_crash.txt')) {
      contents = contents.replace(
        /super\.onCreate\(savedInstanceState\)/,
        `val crashFile = java.io.File(filesDir, "startup_crash.txt")
    if (crashFile.exists()) {
      val msg = crashFile.readText()
      crashFile.delete()
      super.onCreate(null)
      val scroll = android.widget.ScrollView(this)
      val tv = android.widget.TextView(this)
      tv.text = "MAIN_APPLICATION CRASH:\\n\\n$msg"
      tv.setTextColor(android.graphics.Color.WHITE)
      tv.setBackgroundColor(android.graphics.Color.parseColor("#1A0505"))
      tv.setPadding(36, 64, 36, 64)
      tv.textSize = 12f
      scroll.addView(tv)
      setContentView(scroll)
      return
    }
    Thread.setDefaultUncaughtExceptionHandler { _, throwable ->
      val sw = java.io.StringWriter()
      throwable.printStackTrace(java.io.PrintWriter(sw))
      val stackTrace = sw.toString()
      runOnUiThread {
        val scroll = android.widget.ScrollView(this)
        val tv = android.widget.TextView(this)
        tv.text = "MAIN_ACTIVITY CRASH:\\n\\n$stackTrace"
        tv.setTextColor(android.graphics.Color.WHITE)
        tv.setBackgroundColor(android.graphics.Color.parseColor("#1A0505"))
        tv.setPadding(36, 64, 36, 64)
        tv.textSize = 12f
        scroll.addView(tv)
        setContentView(scroll)
      }
    }
    super.onCreate(savedInstanceState)`
      );
      modConfig.modResults.contents = contents;
    }

    return modConfig;
  });

  return config;
};

module.exports = withCrashLogger;
