/**
 * Strict blacklist of Android TV / Google TV / Fire TV system packages
 * that must never appear in the user-facing launcher dock or library.
 */
export const SYSTEM_PACKAGE_EXACT: readonly string[] = [
  'com.android.settings',
  'com.android.systemui',
  'com.google.android.gms',
  'com.google.android.gsf',
  'com.google.android.tts',
  'com.google.android.tvlauncher',
  'com.google.android.apps.tv.launcherx',
  'com.google.android.backdrop',
  'com.google.android.inputmethod.latin',
  'com.android.bluetooth',
  'com.android.vending',
  'com.android.shell',
  'com.android.tv.settings',
  'com.amazon.tv.launcher',
  'com.amazon.tv.settings',
  'com.free.your.tv',
  'io.freeyourtv.launcher'
];

export const SYSTEM_PACKAGE_PREFIXES: readonly string[] = [
  'com.android.providers.',
  'com.android.internal.',
  'com.android.server.',
  'com.android.inputmethod.',
  'com.google.android.overlay.',
  'com.google.android.ext.',
  'com.android.theme.'
];

export function isSystemPackage(packageName: string): boolean {
  const pkg = packageName.toLowerCase();
  if (SYSTEM_PACKAGE_EXACT.includes(pkg)) return true;
  return SYSTEM_PACKAGE_PREFIXES.some((prefix) => pkg.startsWith(prefix));
}
