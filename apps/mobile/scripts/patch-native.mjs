// Adds what voice and video need to the generated native projects:
// microphone, camera and notification permissions (Android manifest, iOS Info.plist).
import fs from 'fs';

const platform = process.argv[2];

if (platform === 'android') {
  const file = 'android/app/src/main/AndroidManifest.xml';
  let xml = fs.readFileSync(file, 'utf8');
  const perms = ['RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS', 'CAMERA', 'POST_NOTIFICATIONS', 'WAKE_LOCK', 'BLUETOOTH_CONNECT'];
  for (const p of perms) {
    const line = `<uses-permission android:name="android.permission.${p}" />`;
    if (!xml.includes(`android.permission.${p}"`)) xml = xml.replace('</manifest>', `    ${line}\n</manifest>`);
  }
  for (const f of ['android.hardware.camera', 'android.hardware.microphone']) {
    if (!xml.includes(f)) xml = xml.replace('</manifest>', `    <uses-feature android:name="${f}" android:required="false" />\n</manifest>`);
  }
  fs.writeFileSync(file, xml);
  console.log('Android permissions added');
} else if (platform === 'ios') {
  const file = 'ios/App/App/Info.plist';
  let plist = fs.readFileSync(file, 'utf8');
  const add = {
    NSMicrophoneUsageDescription: 'Bimzi uses your microphone for voice chat and calls.',
    NSCameraUsageDescription: 'Bimzi uses your camera for video calls.',
    NSPhotoLibraryUsageDescription: 'Bimzi lets you pick photos to send and to use on your profile.',
  };
  for (const [k, v] of Object.entries(add)) {
    if (!plist.includes(`<key>${k}</key>`)) plist = plist.replace(/<\/dict>\s*<\/plist>\s*$/, `\t<key>${k}</key>\n\t<string>${v}</string>\n</dict>\n</plist>\n`);
  }
  if (!plist.includes('<key>UIBackgroundModes</key>')) plist = plist.replace(/<\/dict>\s*<\/plist>\s*$/, `\t<key>UIBackgroundModes</key>\n\t<array>\n\t\t<string>audio</string>\n\t\t<string>voip</string>\n\t</array>\n</dict>\n</plist>\n`);
  fs.writeFileSync(file, plist);
  console.log('iOS permissions added');
} else {
  console.error('Usage: node scripts/patch-native.mjs android|ios');
  process.exit(1);
}
