import React, { useState, useRef, useEffect } from 'react';
import { SearchIcon, TranslateIcon, CheckIcon } from './Icons';
import { NotificationBell } from './NotificationBell';
import { User, View, VideoCallNotification } from '../types';
import { languages } from '../data/translations';

interface HeaderProps {
    sidebarOpen: boolean;
    setSidebarOpen: (open: boolean) => void;
    user: User;
    language: string;
    setLanguage: (lang: string) => void;
    setActiveView?: (view: View) => void;
    onAcceptCall?: (call: VideoCallNotification) => void;
}

export const Header: React.FC<HeaderProps> = ({ sidebarOpen, setSidebarOpen, user, language, setLanguage, setActiveView, onAcceptCall }) => {
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setDropdownOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    return (
        <header className="bg-white shadow-sm flex items-center justify-between px-4 py-3 sm:px-6 flex-shrink-0">
            <div className="flex items-center">
                <button
                    onClick={() => setSidebarOpen(!sidebarOpen)}
                    className="text-gray-500 focus:outline-none focus:text-gray-600 lg:hidden"
                >
                    <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M4 6H20M4 12H20M4 18H11V16H4V18Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                </button>
                <div className="relative ml-4 hidden md:block">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3">
                        <SearchIcon className="w-5 h-5 text-gray-400"/>
                    </span>
                    <input
                        className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm placeholder-gray-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                        type="text"
                        placeholder="Search"
                    />
                </div>
            </div>
            <div className="flex items-center">
                {user.role === 'doctor' && setActiveView && (
                    <NotificationBell
                        onAcceptCall={(notification) => {
                            // Set the accepted call and navigate to video call
                            if (onAcceptCall) {
                                onAcceptCall(notification);
                            }
                            setActiveView(View.VideoCall);
                        }}
                        onDeclineCall={(notificationId) => {
                            // Handle decline - could show a message or just remove notification
                            console.log('Call declined:', notificationId);
                        }}
                    />
                )}
                <div className="relative" ref={dropdownRef}>
                    <button
                        onClick={() => setDropdownOpen(!dropdownOpen)}
                        className="p-2 rounded-full hover:bg-gray-100 text-gray-500 focus:outline-none"
                    >
                        <TranslateIcon className="w-6 h-6" />
                    </button>
                    {dropdownOpen && (
                        <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-xl z-20 border">
                            <ul>
                                {languages.map((lang) => (
                                    <li key={lang.code}>
                                        <a
                                            href="#"
                                            onClick={(e) => {
                                                e.preventDefault();
                                                setLanguage(lang.code);
                                                setDropdownOpen(false);
                                            }}
                                            className={`flex justify-between items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 ${language === lang.code ? 'bg-gray-100' : ''}`}
                                        >
                                            <span>{lang.nativeName}</span>
                                            {language === lang.code && <CheckIcon className="w-5 h-5 text-green-500" />}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>

                <p className="text-gray-700 hidden sm:block ml-4">{user.name}</p>
                <div className="ml-4 w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center text-white font-bold">
                    {user.initials}
                </div>
            </div>
        </header>
    );
};