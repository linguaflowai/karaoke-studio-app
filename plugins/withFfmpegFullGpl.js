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

      if (!contents.includes('io.github.maitrungduc1410:ffmpeg-kit-full-gpl')) {
        contents += `
allprojects {
    configurations.all {
        resolutionStrategy.eachDependency { details ->
            if (details.requested.group == 'com.arthenica' && details.requested.name.startsWith('ffmpeg-kit')) {
                details.useTarget "io.github.maitrungduc1410:ffmpeg-kit-full-gpl:6.0.1"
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
