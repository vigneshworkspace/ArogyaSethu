import React from 'react';
import { Bell, Phone, PhoneOff, Video } from 'lucide-react';
import { useNotifications } from './NotificationContext';
import { VideoCallNotification } from '../types';

interface NotificationBellProps {
  onAcceptCall: (notification: VideoCallNotification) => void;
  onDeclineCall: (notificationId: string) => void;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  onAcceptCall,
  onDeclineCall
}) => {
  const { notifications, removeNotification } = useNotifications();
  const [showNotifications, setShowNotifications] = React.useState(false);

  const videoCallNotifications = notifications.filter(
    (n): n is VideoCallNotification => n.type === 'incoming-call'
  );

  const handleAcceptCall = (notification: VideoCallNotification) => {
    onAcceptCall(notification);
    removeNotification(notification.id);
    setShowNotifications(false);
  };

  const handleDeclineCall = (notificationId: string) => {
    onDeclineCall(notificationId);
    removeNotification(notificationId);
    setShowNotifications(false);
  };

  return (
    <div className="relative">
      {/* Notification Bell Button */}
      <button
        onClick={() => setShowNotifications(!showNotifications)}
        className={`relative p-2 rounded-full transition-colors ${
          videoCallNotifications.length > 0
            ? 'bg-red-100 text-red-600 hover:bg-red-200'
            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
        }`}
      >
        <Bell className="w-5 h-5" />
        {videoCallNotifications.length > 0 && (
          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
            {videoCallNotifications.length}
          </span>
        )}
      </button>

      {/* Notification Dropdown */}
      {showNotifications && (
        <div className="absolute right-0 mt-2 w-80 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
          <div className="p-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-800">Notifications</h3>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {videoCallNotifications.length === 0 ? (
              <div className="p-4 text-center text-gray-500">
                <Bell className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p>No new notifications</p>
              </div>
            ) : (
              <div className="p-2">
                {videoCallNotifications.map((notification) => (
                  <div
                    key={notification.id}
                    className="p-4 bg-blue-50 border border-blue-200 rounded-lg mb-2"
                  >
                    <div className="flex items-start space-x-3">
                      <div className="flex-shrink-0">
                        <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                          <Video className="w-5 h-5 text-blue-600" />
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900">
                          Incoming Video Call
                        </p>
                        <p className="text-sm text-gray-600">
                          From: <span className="font-medium">{notification.fromUser.name}</span>
                          <span className="text-xs text-gray-500 ml-1">
                            ({notification.fromUser.role})
                          </span>
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          {new Date(notification.timestamp).toLocaleTimeString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex space-x-2 mt-3">
                      <button
                        onClick={() => handleAcceptCall(notification)}
                        className="flex-1 bg-green-600 text-white px-3 py-2 rounded-lg text-sm font-medium hover:bg-green-700 transition-colors flex items-center justify-center"
                      >
                        <Phone className="w-4 h-4 mr-1" />
                        Accept
                      </button>
                      <button
                        onClick={() => handleDeclineCall(notification.id)}
                        className="flex-1 bg-red-600 text-white px-3 py-2 rounded-lg text-sm font-medium hover:bg-red-700 transition-colors flex items-center justify-center"
                      >
                        <PhoneOff className="w-4 h-4 mr-1" />
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Overlay to close dropdown when clicking outside */}
      {showNotifications && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowNotifications(false)}
        />
      )}
    </div>
  );
};
