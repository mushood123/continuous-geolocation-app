# GPS Logger Expo App - Setup Guide for Existing Project

## Installation Steps for Your Existing StickerSmash App

### 1. Install Required Dependencies

In your existing project directory, run:

```bash
npx expo install expo-location expo-notifications expo-task-manager expo-background-fetch @react-native-async-storage/async-storage
```

### 2. Update app.json

Replace your current `app.json` with the updated configuration that includes the GPS tracking permissions and plugins.

### 3. Install Additional Dependencies

```bash
npm install @expo/vector-icons
```

### 4. Replace App.tsx

Replace your current `App.tsx` (or App.js) with the GPS Logger app code provided.

### 5. Add TypeScript Support (if not already configured)

```bash
npx expo install typescript @types/react
```

Create or update `tsconfig.json`:
```json
{
  "extends": "expo/tsconfig.base",
  "compilerOptions": {
    "strict": true
  }
}
```

## Running the App

### Development Mode

```bash
# Start development server
npx expo start

# Run on Android device/emulator
npx expo start --android

# Run on iOS device/simulator (macOS only)
npx expo start --ios

# Run on web browser
npx expo start --web
```

### Testing GPS Features

⚠️ **Important**: GPS functionality requires a **physical device** - it won't work properly in simulators/emulators.

1. **Install Expo Go** app on your phone
2. **Scan QR code** from the terminal or Expo DevTools
3. **Allow location permissions** when prompted
4. **Test background functionality** by minimizing the app during tracking

## Features Overview

### Core Functionality
- ✅ **1-second GPS logging** for exactly 60 minutes
- ✅ **Background tracking** continues when app is minimized
- ✅ **Cross-platform** (iOS & Android)
- ✅ **Permission handling** for location access
- ✅ **Data persistence** using AsyncStorage
- ✅ **Real-time display** of coordinates and countdown
- ✅ **Export functionality** (console output)

### Background Features
- **Location Task Manager**: Handles background GPS updates
- **Background Fetch**: Periodic background processing
- **Foreground Service**: Android notification during tracking
- **Notifications**: Status updates and completion alerts

## Important Notes

### Permissions
- **iOS**: App will request "When in Use" then "Always" location permission
- **Android**: Requires fine location and background location permissions
- **Android 10+**: Background location requires additional user approval

### Battery Optimization
- Users may need to disable battery optimization for the app
- Some Android manufacturers have aggressive power management
- iOS handles background location more efficiently

### Data Storage
- Coordinates stored locally in AsyncStorage
- Each coordinate ~200 bytes (3600 coords ≈ 700KB)
- Data persists between app restarts

## Building for Production

### Using EAS Build (Recommended)

1. **Install EAS CLI**:
```bash
npm install -g @expo/eas-cli
```

2. **Configure EAS**:
```bash
eas build:configure
```

3. **Build for Android**:
```bash
eas build --platform android --profile preview
```

4. **Build for iOS**:
```bash
eas build --platform ios --profile preview
```

### Local Building (Alternative)

For Android APK:
```bash
npx expo run:android --variant release
```

## Testing Checklist

### Basic Functionality
- [ ] App launches without crashes
- [ ] Location permissions granted
- [ ] Start tracking button works
- [ ] Real-time coordinate display
- [ ] Timer countdown functions
- [ ] Stop tracking works

### Background Testing
- [ ] Start tracking
- [ ] Minimize app (home button)
- [ ] Wait 2-3 minutes
- [ ] Reopen app
- [ ] Verify coordinates were logged during background

### Extended Testing
- [ ] 60-minute automatic stop
- [ ] App restart during tracking (should resume)
- [ ] Data export functionality
- [ ] Clear data function

## Troubleshooting

### Common Issues

1. **"Location permission denied"**
   - Go to device Settings > Apps > [Your App] > Permissions
   - Enable Location and select "Allow all the time"

2. **"Background tracking stops"**
   - Check battery optimization settings
   - Disable "Battery optimization" for your app
   - Ensure "Background app refresh" is enabled (iOS)

3. **"Poor GPS accuracy"**
   - Test outdoors with clear sky view
   - Enable "High accuracy" location mode
   - Check if GPS is enabled in device settings

4. **"App crashes on start"**
   - Clear Expo cache: `npx expo start --clear`
   - Reinstall dependencies: `rm -rf node_modules && npm install`

### Platform-Specific Issues

**Android:**
- Some manufacturers (Samsung, Xiaomi, Huawei) have aggressive battery management
- May need to whitelist app in manufacturer's battery optimization settings
- Background location requires Android 10+ specific permission flow

**iOS:**
- Background location requires "Always" permission
- iOS may throttle background updates to preserve battery
- Requires valid Apple Developer account for production builds

## Production Considerations

### Privacy & Compliance
- Add clear privacy policy explaining location data usage
- Implement user consent flow
- Consider data encryption for stored coordinates
- Add data retention policies

### Performance Optimization
- Implement coordinate data pagination for large datasets
- Add option to adjust tracking intervals
- Consider cloud storage for coordinate backup
- Add data compression for large tracking sessions

### User Experience
- Add map visualization of tracked route
- Implement route statistics (distance, average speed)
- Add sharing functionality for tracked routes
- Consider offline mode support

This setup provides a robust foundation for GPS tracking with Expo, leveraging the latest SDK features and best practices for background location tracking.