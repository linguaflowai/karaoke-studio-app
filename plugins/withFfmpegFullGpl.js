const {
  withProjectBuildGradle,
  withAppBuildGradle,
  withDangerousMod,
} = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const withFfmpegFullGpl = (config) => {
  config = withProjectBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language === 'groovy') {
      let contents = modConfig.modResults.contents;

      if (!contents.includes('ffmpegKitPackage')) {
        contents = contents.replace(
          /buildscript\s*\{/,
          `buildscript {\n    ext {\n        ffmpegKitPackage = "full-gpl"\n    }`
        );
      }

      if (!contents.includes('dev.ffmpegkit-maintained:ffmpeg-kit-full-gpl')) {
        contents += `
allprojects {
    repositories {
        mavenCentral()
    }
    configurations.all {
        resolutionStrategy.eachDependency { details ->
            if (details.requested.group == 'com.arthenica' && details.requested.name.startsWith('ffmpeg-kit')) {
                details.useTarget "dev.ffmpegkit-maintained:ffmpeg-kit-full-gpl:8.1.7"
            }
        }
    }
}
`;
      }

      modConfig.modResults.contents = contents;
    }
    return modConfig;
  });

  config = withAppBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language === 'groovy') {
      let contents = modConfig.modResults.contents;
      if (!contents.includes('pickFirst \'lib/**/libc++_shared.so\'')) {
        contents = contents.replace(
          /android\s*\{/,
          `android {\n    packagingOptions {\n        jniLibs {\n            useLegacyPackaging = true\n        }\n        pickFirst 'lib/**/libc++_shared.so'\n    }`
        );
      }
      modConfig.modResults.contents = contents;
    }
    return modConfig;
  });

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const proguardPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'proguard-rules.pro'
      );
      const keepRules = `
# Keep FFmpegKit & React Native native JNI classes
-keep class com.arthenica.** { *; }
-dontwarn com.arthenica.**
`;
      if (fs.existsSync(proguardPath)) {
        const current = fs.readFileSync(proguardPath, 'utf8');
        if (!current.includes('com.arthenica')) {
          fs.writeFileSync(proguardPath, current + keepRules, 'utf8');
        }
      }
      return modConfig;
    },
  ]);

  return config;
};

module.exports = withFfmpegFullGpl;
