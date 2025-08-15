// App.js
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ScrollView,
  Platform,
  AppState,
} from 'react-native';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as TaskManager from 'expo-task-manager';
import * as BackgroundFetch from 'expo-background-fetch';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';

const LOCATION_TASK_NAME = 'background-location-task';
const BACKGROUND_FETCH_TASK = 'background-fetch-task';

// Configure notifications
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

// Define background location task
TaskManager.defineTask(LOCATION_TASK_NAME, ({ data, error }) => {
  if (error) {
    console.error('Background location task error:', error);
    return;
  }
  if (data) {
    const { locations } = data;
    console.log('Received new locations:', locations);
    
    // Store locations in AsyncStorage
    locations.forEach(async (location) => {
      const coordinate = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy,
        timestamp: new Date().toISOString(),
        speed: location.coords.speed,
        heading: location.coords.heading,
        altitude: location.coords.altitude,
      };

      try {
        const stored = await AsyncStorage.getItem('coordinates');
        const existingCoords = stored ? JSON.parse(stored) : [];
        const updatedCoords = [...existingCoords, coordinate];
        
        await AsyncStorage.setItem('coordinates', JSON.stringify(updatedCoords));
        await AsyncStorage.setItem('lastUpdate', new Date().toISOString());
        
        // Check if 60 minutes have passed
        const startTime = await AsyncStorage.getItem('trackingStartTime');
        if (startTime) {
          const start = new Date(startTime);
          const now = new Date();
          const elapsed = (now.getTime() - start.getTime()) / 1000;
          
          if (elapsed >= 3600) { // 60 minutes
            await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
            await AsyncStorage.setItem('isTracking', 'false');
            
            // Send completion notification
            await Notifications.scheduleNotificationAsync({
              content: {
                title: 'GPS Tracking Complete',
                body: `60-minute tracking session completed. Logged ${updatedCoords.length} coordinates.`,
              },
              trigger: null,
            });
          }
        }
      } catch (error) {
        console.error('Error storing coordinate:', error);
      }
    });
  }
});

// Define background fetch task
TaskManager.defineTask(BACKGROUND_FETCH_TASK, async () => {
  try {
    // This task runs periodically in the background
    const isTracking = await AsyncStorage.getItem('isTracking');
    
    if (isTracking === 'true') {
      // Update app badge or send notification if needed
      const stored = await AsyncStorage.getItem('coordinates');
      const coordinates = stored ? JSON.parse(stored) : [];
      
      // You can add additional background processing here
      console.log(`Background fetch: ${coordinates.length} coordinates logged`);
    }
    
    return BackgroundFetch.BackgroundFetchResult.NewData;
  } catch (error) {
    console.error('Background fetch error:', error);
    return BackgroundFetch.BackgroundFetchResult.Failed;
  }
});

const App = () => {
  const [isTracking, setIsTracking] = useState(false);
  const [coordinates, setCoordinates] = useState([]);
  const [timeRemaining, setTimeRemaining] = useState(3600); // 60 minutes in seconds
  const [currentLocation, setCurrentLocation] = useState(null);
  const [hasLocationPermission, setHasLocationPermission] = useState(false);
  const [hasNotificationPermission, setHasNotificationPermission] = useState(false);
  
  const timerRef = useRef(null);
  const appStateRef = useRef(AppState.currentState);

  useEffect(() => {
    initializeApp();
    
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    
    return () => {
      subscription?.remove();
      cleanup();
    };
  }, []);

  const initializeApp = async () => {
    await requestPermissions();
    await loadStoredCoordinates();
    await registerBackgroundFetch();
  };

  const registerBackgroundFetch = async () => {
    try {
      await BackgroundFetch.registerTaskAsync(BACKGROUND_FETCH_TASK, {
        minimumInterval: 15000, // 15 seconds
        stopOnTerminate: false,
        startOnBoot: true,
      });
    } catch (error) {
      console.error('Background fetch registration error:', error);
    }
  };

  const handleAppStateChange = useCallback((nextAppState) => {
    if (appStateRef.current.match(/inactive|background/) && nextAppState === 'active') {
      // App came to foreground
      loadStoredCoordinates();
    }
    appStateRef.current = nextAppState;
  }, []);

  const requestPermissions = async () => {
    try {
      // Request notification permissions
      const { status: notificationStatus } = await Notifications.requestPermissionsAsync();
      setHasNotificationPermission(notificationStatus === 'granted');

      // Request location permissions
      const { status: foregroundStatus } = await Location.requestForegroundPermissionsAsync();
      
      if (foregroundStatus === 'granted') {
        const { status: backgroundStatus } = await Location.requestBackgroundPermissionsAsync();
        setHasLocationPermission(foregroundStatus === 'granted');
        
        if (backgroundStatus !== 'granted') {
          Alert.alert(
            'Background Location',
            'For continuous tracking, please allow background location access in your device settings.',
            [{ text: 'OK' }]
          );
        }
      } else {
        Alert.alert(
          'Location Permission Required',
          'This app needs location permission to track GPS coordinates.',
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      console.error('Permission request error:', error);
    }
  };

  const getCurrentPosition = async () => {
    try {
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
        maximumAge: 5000,
        timeout: 15000,
      });

      return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy,
        timestamp: new Date().toISOString(),
        speed: location.coords.speed,
        heading: location.coords.heading,
        altitude: location.coords.altitude,
      };
    } catch (error) {
      console.error('Get current position error:', error);
      throw error;
    }
  };

  const loadStoredCoordinates = async () => {
    try {
      const stored = await AsyncStorage.getItem('coordinates');
      const trackingState = await AsyncStorage.getItem('isTracking');
      const startTime = await AsyncStorage.getItem('trackingStartTime');
      
      if (stored) {
        const coords = JSON.parse(stored);
        setCoordinates(coords);
        if (coords.length > 0) {
          setCurrentLocation(coords[coords.length - 1]);
        }
      }

      // Check if tracking was interrupted
      if (trackingState === 'true' && startTime) {
        const start = new Date(startTime);
        const now = new Date();
        const elapsed = (now.getTime() - start.getTime()) / 1000; // seconds
        
        if (elapsed < 3600) { // Less than 60 minutes
          const remaining = 3600 - Math.floor(elapsed);
          setTimeRemaining(remaining);
          setIsTracking(true);
          // Resume timer
          resumeTimer(remaining);
        } else {
          // Clean up expired tracking session
          await AsyncStorage.multiRemove(['isTracking', 'trackingStartTime']);
        }
      }
    } catch (error) {
      console.error('Error loading coordinates:', error);
    }
  };

  const resumeTimer = (remaining) => {
    timerRef.current = setInterval(() => {
      setTimeRemaining(prev => {
        const newTime = prev - 1;
        if (newTime <= 0) {
          stopTracking();
          return 0;
        }
        return newTime;
      });
    }, 1000);
  };

  const startTracking = async () => {
    try {
      if (!hasLocationPermission) {
        await requestPermissions();
        return;
      }

      // Clear previous data
      await AsyncStorage.removeItem('coordinates');
      const startTime = new Date().toISOString();
      await AsyncStorage.setItem('trackingStartTime', startTime);
      await AsyncStorage.setItem('isTracking', 'true');
      
      setCoordinates([]);
      setTimeRemaining(3600);
      setIsTracking(true);

      // Show initial notification
      if (hasNotificationPermission) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'GPS Tracking Started',
            body: 'Logging coordinates every second for 60 minutes',
            data: { trackingStarted: true },
          },
          trigger: null,
        });
      }

      // Start background location tracking
      await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 1000, // Update every second
        distanceInterval: 0, // Update regardless of distance
        deferredUpdatesInterval: 1000,
        foregroundService: {
          notificationTitle: 'GPS Logger Active',
          notificationBody: 'Tracking your location...',
          notificationColor: '#27ae60',
        },
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
      });

      // Start timer countdown
      timerRef.current = setInterval(() => {
        setTimeRemaining(prev => {
          const newTime = prev - 1;
          if (newTime <= 0) {
            stopTracking();
            return 0;
          }
          return newTime;
        });
      }, 1000);

      // Get initial position for immediate display
      try {
        const initialPosition = await getCurrentPosition();
        setCurrentLocation(initialPosition);
      } catch (error) {
        console.log('Could not get initial position:', error);
      }

      Alert.alert('Tracking Started', 'GPS logging will continue for 60 minutes, even in background');
    } catch (error) {
      console.error('Error starting tracking:', error);
      Alert.alert('Error', 'Failed to start tracking. Please check location permissions.');
    }
  };

  const stopTracking = async () => {
    try {
      setIsTracking(false);
      
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }

      // Stop background location updates
      const isTaskRegistered = await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
      if (isTaskRegistered) {
        await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
      }

      // Clean up tracking state
      await AsyncStorage.multiRemove(['isTracking', 'trackingStartTime']);

      // Show completion notification
      if (hasNotificationPermission) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'GPS Tracking Stopped',
            body: `Tracking completed. Logged ${coordinates.length} coordinates.`,
          },
          trigger: null,
        });
      }
      
      Alert.alert('Tracking Stopped', `Logged ${coordinates.length} coordinates`);
    } catch (error) {
      console.error('Error stopping tracking:', error);
    }
  };

  const cleanup = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
  };

  const clearData = async () => {
    try {
      await AsyncStorage.multiRemove(['coordinates', 'trackingStartTime', 'isTracking', 'lastUpdate']);
      setCoordinates([]);
      setCurrentLocation(null);
      Alert.alert('Data Cleared', 'All logged coordinates have been cleared');
    } catch (error) {
      console.error('Error clearing data:', error);
    }
  };

  const exportData = async () => {
    try {
      const stored = await AsyncStorage.getItem('coordinates');
      if (stored) {
        const coords = JSON.parse(stored);
        const csvData = 'Latitude,Longitude,Accuracy,Timestamp,Speed,Heading,Altitude\n' +
          coords.map(coord => 
            `${coord.latitude},${coord.longitude},${coord.accuracy || 0},${coord.timestamp},${coord.speed || 0},${coord.heading || 0},${coord.altitude || 0}`
          ).join('\n');
        
        console.log('CSV Data:', csvData);
        Alert.alert(
          'Export Ready', 
          'Coordinate data has been logged to console. In production, you can use expo-sharing or expo-document-picker to save/share the file.',
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      console.error('Error exporting data:', error);
    }
  };

  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const formatCoordinate = (coord) => {
    return coord.toFixed(6);
  };

  if (!hasLocationPermission) {
    return (
      <View style={styles.permissionContainer}>
        <StatusBar style="dark" />
        <Text style={styles.permissionTitle}>Location Permission Required</Text>
        <Text style={styles.permissionText}>
          This app needs location permission to track GPS coordinates.
          {'\n\n'}
          Please allow both "When in Use" and "Always" location access for background tracking.
        </Text>
        <TouchableOpacity
          style={styles.permissionButton}
          onPress={requestPermissions}
        >
          <Text style={styles.buttonText}>Grant Permissions</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <Text style={styles.title}>GPS Coordinate Logger</Text>
      
      <View style={styles.statusContainer}>
        <Text style={styles.statusText}>
          Status: {isTracking ? '🟢 Tracking' : '🔴 Stopped'}
        </Text>
        {isTracking && (
          <Text style={styles.timerText}>
            ⏱️ Time Remaining: {formatTime(timeRemaining)}
          </Text>
        )}
        <Text style={styles.countText}>
          📍 Coordinates Logged: {coordinates.length}
        </Text>
        {!hasNotificationPermission && (
          <Text style={styles.warningText}>
            ⚠️ Notifications disabled - you won't receive tracking updates
          </Text>
        )}
      </View>

      {currentLocation && (
        <View style={styles.locationContainer}>
          <Text style={styles.locationTitle}>📍 Current Location:</Text>
          <Text style={styles.locationText}>
            Lat: {formatCoordinate(currentLocation.latitude)}
          </Text>
          <Text style={styles.locationText}>
            Lng: {formatCoordinate(currentLocation.longitude)}
          </Text>
          <Text style={styles.locationText}>
            Accuracy: {currentLocation.accuracy?.toFixed(1) || 'N/A'}m
          </Text>
          {currentLocation.altitude && (
            <Text style={styles.locationText}>
              Altitude: {currentLocation.altitude.toFixed(1)}m
            </Text>
          )}
          {currentLocation.speed && (
            <Text style={styles.locationText}>
              Speed: {(currentLocation.speed * 3.6).toFixed(1)} km/h
            </Text>
          )}
          <Text style={styles.locationText}>
            Last Update: {new Date(currentLocation.timestamp).toLocaleTimeString()}
          </Text>
        </View>
      )}

      <View style={styles.buttonContainer}>
        <TouchableOpacity
          style={[styles.button, isTracking ? styles.stopButton : styles.startButton]}
          onPress={isTracking ? stopTracking : startTracking}
          disabled={isTracking && timeRemaining <= 0}
        >
          <Text style={styles.buttonText}>
            {isTracking ? '⏹️ Stop Tracking' : '▶️ Start 60min Tracking'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.clearButton]}
          onPress={clearData}
          disabled={isTracking}
        >
          <Text style={styles.buttonText}>🗑️ Clear Data</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.exportButton]}
          onPress={exportData}
          disabled={coordinates.length === 0}
        >
          <Text style={styles.buttonText}>📤 Export Data</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.logContainer} showsVerticalScrollIndicator={false}>
        <Text style={styles.logTitle}>📋 Recent Coordinates:</Text>
        {coordinates.slice(-10).reverse().map((coord, index) => (
          <View key={`${coord.timestamp}-${index}`} style={styles.logItem}>
            <Text style={styles.logText}>
              {formatCoordinate(coord.latitude)}, {formatCoordinate(coord.longitude)}
            </Text>
            <Text style={styles.logSubText}>
              Accuracy: {coord.accuracy?.toFixed(1) || 'N/A'}m
              {coord.speed && ` • Speed: ${(coord.speed * 3.6).toFixed(1)} km/h`}
            </Text>
            <Text style={styles.logTime}>
              {new Date(coord.timestamp).toLocaleTimeString()}
            </Text>
          </View>
        ))}
        {coordinates.length === 0 && (
          <Text style={styles.emptyText}>No coordinates logged yet</Text>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 20,
    paddingTop: Platform.OS === 'ios' ? 60 : 40,
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#f5f5f5',
  },
  permissionTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
    color: '#333',
  },
  permissionText: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 30,
    color: '#666',
    lineHeight: 24,
  },
  permissionButton: {
    backgroundColor: '#27ae60',
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 12,
    elevation: 3,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
    color: '#333',
  },
  statusContainer: {
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 15,
    marginBottom: 20,
    elevation: 4,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  statusText: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 10,
    color: '#333',
  },
  timerText: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#e74c3c',
    marginBottom: 10,
  },
  countText: {
    fontSize: 16,
    color: '#666',
    marginBottom: 5,
  },
  warningText: {
    fontSize: 14,
    color: '#f39c12',
    fontStyle: 'italic',
  },
  locationContainer: {
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 15,
    marginBottom: 20,
    elevation: 4,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  locationTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
    color: '#333',
  },
  locationText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 6,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  buttonContainer: {
    marginBottom: 20,
  },
  button: {
    padding: 18,
    borderRadius: 15,
    marginBottom: 12,
    elevation: 4,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  startButton: {
    backgroundColor: '#27ae60',
  },
  stopButton: {
    backgroundColor: '#e74c3c',
  },
  clearButton: {
    backgroundColor: '#f39c12',
  },
  exportButton: {
    backgroundColor: '#3498db',
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  logContainer: {
    flex: 1,
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 20,
    elevation: 4,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  logTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 15,
    color: '#333',
  },
  logItem: {
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    paddingVertical: 12,
  },
  logText: {
    fontSize: 14,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    color: '#333',
    marginBottom: 4,
  },
  logSubText: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  logTime: {
    fontSize: 12,
    color: '#999',
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
    fontStyle: 'italic',
    marginTop: 40,
  },
});

export default App;