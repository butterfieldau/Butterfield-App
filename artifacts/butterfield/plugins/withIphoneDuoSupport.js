const { withInfoPlist } = require('expo/config-plugins');

/**
 * Configures iOS Info.plist keys required for native iPhone Duo, Split View
 * multitasking, and full orientation adaptability:
 *
 * - UIRequiresFullScreen = false so the app participates in iPhone Duo inner-display
 *   resizing, Split View, and Slide Over without being letterboxed.
 * - UISupportedInterfaceOrientations and UISupportedInterfaceOrientations~ipad
 *   support portrait and both landscape orientations (plus upside-down on expanded
 *   displays) so dynamic window resizing works across all poses.
 */
module.exports = function withIphoneDuoSupport(config) {
  return withInfoPlist(config, (modConfig) => {
    const plist = modConfig.modResults;

    plist.UIRequiresFullScreen = false;

    plist.UISupportedInterfaceOrientations = [
      'UIInterfaceOrientationPortrait',
      'UIInterfaceOrientationLandscapeLeft',
      'UIInterfaceOrientationLandscapeRight',
    ];

    plist['UISupportedInterfaceOrientations~ipad'] = [
      'UIInterfaceOrientationPortrait',
      'UIInterfaceOrientationPortraitUpsideDown',
      'UIInterfaceOrientationLandscapeLeft',
      'UIInterfaceOrientationLandscapeRight',
    ];

    return modConfig;
  });
};
