import React from 'react';
import { Bell, Phone, PhoneOff } from 'lucide-react';
import { useNotifications } from './NotificationContext';
import { Avatar } from './ui/primitives';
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
  const count = videoCallNotifications.length;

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

  // Section label carries the type and the count — the design has no numeric
  // badge, only the presence dot on the glass icon button (design.md §4).
  const panelLabel =
    count === 0 ? 'Notifications' : count === 1 ? 'Incoming video call' : `Incoming video calls · ${count}`;

  return (
    <div className="relative">
      <button
        className="fr-icon-btn"
        title="Notifications"
        onClick={() => setShowNotifications(!showNotifications)}
      >
        <Bell className="w-5 h-5" />
        {count > 0 && <span className="dot" />}
      </button>

      {showNotifications && (
        <div
          className="fr-glass"
          style={{ position: 'absolute', right: 0, top: 'calc(100% + 10px)', width: 330, borderRadius: 26, zIndex: 50 }}
        >
          <p className="fr-label">{panelLabel}</p>

          {count === 0 ? (
            <div className="empty" style={{ padding: 0 }}>
              <Bell className="w-4 h-4" />
              <span>No new notifications</span>
            </div>
          ) : (
            <div style={{ maxHeight: 340, overflowY: 'auto' }}>
              {videoCallNotifications.map((notification, i) => (
                <div
                  key={notification.id}
                  style={
                    i === 0
                      ? undefined
                      : { marginTop: 18, paddingTop: 18, borderTop: '1px solid var(--hairline-2)' }
                  }
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
                    <Avatar name={notification.fromUser.name} size={44} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p className="fr-name fr-name-sm">{notification.fromUser.name}</p>
                      <p className="fr-meta" style={{ textTransform: 'capitalize' }}>
                        {notification.fromUser.role} ·{' '}
                        {new Date(notification.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="fr-btn-row" style={{ marginTop: 16 }}>
                    <button className="fr-btn fr-btn-ink" onClick={() => handleAcceptCall(notification)}>
                      <Phone className="w-4 h-4" />
                      Accept
                    </button>
                    <button className="fr-btn fr-btn-ghost" onClick={() => handleDeclineCall(notification.id)}>
                      <PhoneOff className="w-4 h-4" />
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Overlay to close the panel when clicking outside */}
      {showNotifications && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowNotifications(false)}
        />
      )}
    </div>
  );
};
