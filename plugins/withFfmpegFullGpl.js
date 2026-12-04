const { withProjectBuildGradle } = require('expo/config-plugins');

const withFfmpegFullGpl = (config) => {
  return withProjectBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language === 'groovy') {
      const contents = modConfig.modResults.contents;
      if (!contents.includes('ffmpegKitPackage')) {
        modConfig.modResults.contents = contents.replace(
          /buildscript\s*\{/,
          `buildscript {\n    ext {\n        ffmpegKitPackage = "full-gpl"\n    }`
        );
      }
    }
    return modConfig;
  });
};

module.exports = withFfmpegFullGpl;
