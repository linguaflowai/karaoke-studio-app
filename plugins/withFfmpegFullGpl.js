const { withProjectBuildGradle } = require('expo/config-plugins');

const withFfmpegFullGpl = (config) => {
  return withProjectBuildGradle(config, (modConfig) => {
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
                details.useTarget "dev.ffmpegkit-maintained:ffmpeg-kit-full-gpl:6.0.3"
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
};

module.exports = withFfmpegFullGpl;
