const { withMainActivity } = require('expo/config-plugins');

const withCrashLogger = (config) => {
  return withMainActivity(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    if (!contents.includes('setDefaultUncaughtExceptionHandler')) {
      contents = contents.replace(
        /super\.onCreate\(savedInstanceState\)/,
        `Thread.setDefaultUncaughtExceptionHandler { _, throwable ->
      val sw = java.io.StringWriter()
      throwable.printStackTrace(java.io.PrintWriter(sw))
      val stackTrace = sw.toString()
      runOnUiThread {
        val scroll = android.widget.ScrollView(this)
        val tv = android.widget.TextView(this)
        tv.text = "NATIVE CRASH:\\n\\n$stackTrace"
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
};

module.exports = withCrashLogger;
