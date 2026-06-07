# TeleHealth Connect - Doctor-Patient Video Conference App

A professional video conferencing application built with React, TypeScript, and Agora SDK for secure doctor-patient consultations with an intelligent queue system.

## Features

- **Agora SDK Integration**: High-quality video and audio calls
- **Role-Based System**: Separate interfaces for doctors and patients
- **Queue Management**: Automatic queue system for multiple users
- **1-on-1 Calls**: Ensures private consultations between doctor and patient
- **Real-time Controls**: Mute, video toggle, and call management
- **Responsive Design**: Works seamlessly on desktop and tablet devices
- **Professional UI**: Medical-themed design with intuitive interface

## Setup Instructions

### 1. Get Agora Credentials

1. Visit [Agora.io](https://www.agora.io/) and create a free account
2. Create a new project in the Agora Console
3. Copy your App ID from the project dashboard

### 2. Configure the App

1. Open `src/App.tsx`
2. Replace `'your-agora-app-id'` with your actual Agora App ID:
   ```typescript
   const APP_ID = 'your-actual-agora-app-id';
   ```

### 3. Install and Run

```bash
npm install
npm run dev
```

## How It Works

### Queue System
- Users select their role (Doctor or Patient) and join the queue
- The system automatically pairs the first doctor with the first patient
- Additional users wait in queue and are notified of their position
- When a call ends, the next pair is automatically matched

### Call Features
- **Video Toggle**: Enable/disable camera
- **Audio Toggle**: Mute/unmute microphone  
- **End Call**: Leave the current call and return to queue
- **Picture-in-Picture**: Local video overlay during calls

### Security Considerations

For production use, implement:
- **Token Authentication**: Replace `null` token with server-generated tokens
- **User Authentication**: Add proper login/registration system
- **HIPAA Compliance**: Ensure proper data handling for medical applications
- **SSL/TLS**: Use HTTPS for secure communication

## Production Deployment

1. Set up Agora token server for authentication
2. Configure environment variables for sensitive data
3. Implement proper user management and authentication
4. Add logging and monitoring for call quality
5. Set up HIPAA-compliant infrastructure if handling medical data

## API Reference

The app uses Agora RTC SDK v4.x with the following key methods:
- `AgoraRTC.createClient()`: Initialize RTC client
- `client.join()`: Join a channel
- `AgoraRTC.createCameraVideoTrack()`: Create video track
- `AgoraRTC.createMicrophoneAudioTrack()`: Create audio track
- `client.publish()`: Publish local tracks
- `client.subscribe()`: Subscribe to remote tracks

## Browser Support

- Chrome 58+
- Firefox 56+
- Safari 11+
- Edge 79+

## License

This project is for demonstration purposes. Please ensure compliance with your local healthcare regulations when deploying for medical use.