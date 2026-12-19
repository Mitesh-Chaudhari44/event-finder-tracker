import React, { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export const SocketProvider = ({ children }) => {
  const { token, isAuthenticated } = useAuth();
  const [socket, setSocket] = useState(null);
  const configuredSocketUrl = import.meta.env.VITE_SOCKET_URL?.trim();
  const socketUrl = configuredSocketUrl || (import.meta.env.DEV ? 'http://localhost:5000' : '');
  const isLoopbackUrl = /^(https?:\/\/)?(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(socketUrl);
  const isConfigured = Boolean(socketUrl) && (import.meta.env.DEV || !isLoopbackUrl);

  useEffect(() => {
    if (!token || !isAuthenticated) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
      }
      return;
    }

    if (!isConfigured) {
      setSocket(null);
      return;
    }

    const newSocket = io(socketUrl, {
      auth: {
        token: `Bearer ${token}`,
      },
      reconnectionAttempts: 5,
    });

    newSocket.on('connect', () => {
      console.log('[Socket.IO]: Connected with socket ID:', newSocket.id);
    });

    newSocket.on('connect_error', (err) => {
      console.warn('[Socket.IO]: Connection error:', err.message);
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [token, isAuthenticated, socketUrl, isConfigured]);

  return (
    <SocketContext.Provider value={{ socket, configured: isConfigured }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context.socket;
};

export const useSocketConfigured = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocketConfigured must be used within a SocketProvider');
  }
  return context.configured;
};
