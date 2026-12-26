import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const IOS_APP_DIR = path.join(ROOT, 'ios', 'App', 'App');
const INFO_PLIST = path.join(IOS_APP_DIR, 'Info.plist');
const APPICON_DIR = path.join(IOS_APP_DIR, 'Assets.xcassets', 'AppIcon.appiconset');

if (!fs.existsSync(INFO_PLIST)) {
  console.error('ios/App/App/Info.plist not found. Run `npx cap add ios` first.');
  process.exit(1);
}

// 1. Patch Info.plist for Background Audio, Local Network Wi-Fi access, and HTTP/HTTPS server connectivity
let plist = fs.readFileSync(INFO_PLIST, 'utf-8');

const injectKeyIfMissing = (keyName, xmlBlock) => {
  if (!plist.includes(`<key>${keyName}</key>`)) {
    plist = plist.replace(/<\/dict>\s*<\/plist>\s*$/, `${xmlBlock}\n</dict>\n</plist>\n`);
  }
};

injectKeyIfMissing(
  'UIBackgroundModes',
  `	<key>UIBackgroundModes</key>
	<array>
		<string>audio</string>
	</array>`
);

injectKeyIfMissing(
  'NSAppTransportSecurity',
  `	<key>NSAppTransportSecurity</key>
	<dict>
		<key>NSAllowsArbitraryLoads</key>
		<true/>
		<key>NSAllowsLocalNetworking</key>
		<true/>
	</dict>`
);

injectKeyIfMissing(
  'NSLocalNetworkUsageDescription',
  `	<key>NSLocalNetworkUsageDescription</key>
	<string>SoundWave подключается к вашему серверу SoundWave на ПК в локальной Wi-Fi сети для воспроизведения музыки и синхронизации «Моей волны».</string>`
);

injectKeyIfMissing(
  'UIUserInterfaceStyle',
  `	<key>UIUserInterfaceStyle</key>
	<string>Dark</string>`
);

fs.writeFileSync(INFO_PLIST, plist, 'utf-8');
console.log('Patched iOS Info.plist (Background Audio + Local Network + ATS + Dark mode).');

// 2. Install 1024x1024 iOS App Icon (Apple single-size universal AppIcon)
const iconSrc = path.join(ROOT, 'desktop', 'ios-icon-1024.png');
if (fs.existsSync(iconSrc) && fs.existsSync(APPICON_DIR)) {
  const destIcon = path.join(APPICON_DIR, 'AppIcon-512@2x.png');
  fs.copyFileSync(iconSrc, destIcon);
  const contentsJson = {
    images: [
      {
        filename: 'AppIcon-512@2x.png',
        idiom: 'universal',
        platform: 'ios',
        size: '1024x1024',
      },
    ],
    info: {
      author: 'xcode',
      version: 1,
    },
  };
  fs.writeFileSync(
    path.join(APPICON_DIR, 'Contents.json'),
    JSON.stringify(contentsJson, null, 2),
    'utf-8'
  );
  console.log('Installed 1024x1024 iOS AppIcon.');
}

// 3. Configure LaunchScreen storyboard dark background if present
const launchStoryboard = path.join(IOS_APP_DIR, 'Base.lproj', 'LaunchScreen.storyboard');
if (fs.existsSync(launchStoryboard)) {
  let sb = fs.readFileSync(launchStoryboard, 'utf-8');
  sb = sb.replace(
    /systemBackgroundColor/g,
    'labelColor'
  );
  fs.writeFileSync(launchStoryboard, sb, 'utf-8');
}
