// FIX: Implemented a role-based, responsive sidebar component.
import React from 'react';
import { User, UserRole, View } from '../types';
import { 
    CalendarIcon, ChartBarIcon, ClipboardListIcon, CogIcon, CollectionIcon, DocumentTextIcon, 
    LogoutIcon, SearchIcon, SparklesIcon, UserCircleIcon, UserGroupIcon, QuestionMarkCircleIcon 
} from './Icons';

interface SidebarProps {
    sidebarOpen: boolean;
    activeView: View;
    setActiveView: (view: View) => void;
    user: User;
    onLogout: () => void;
    t: any;
}

const NavLink: React.FC<{
    icon: React.ReactNode;
    label: string;
    isActive: boolean;
    onClick: () => void;
}> = ({ icon, label, isActive, onClick }) => (
    <button
        onClick={onClick}
        className={`w-full flex items-center px-4 py-2.5 text-sm font-medium rounded-lg transition-colors ${
            isActive
                ? 'bg-blue-600 text-white'
                : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
        }`}
    >
        {icon}
        <span className="ml-3">{label}</span>
    </button>
);

export const Sidebar: React.FC<SidebarProps> = ({ sidebarOpen, activeView, setActiveView, user, onLogout, t }) => {
    
    const doctorNav = [
        { view: View.Dashboard, label: t.sidebar.dashboard, icon: <ChartBarIcon className="w-5 h-5" /> },
        { view: View.Patients, label: t.sidebar.patients, icon: <UserGroupIcon className="w-5 h-5" /> },
        { view: View.Consultations, label: t.sidebar.consultations, icon: <CalendarIcon className="w-5 h-5" /> },
        { view: View.Search, label: t.sidebar.search, icon: <SearchIcon className="w-5 h-5" /> },
    ];

    const patientNav = [
        { view: View.PatientDashboard, label: t.sidebar.dashboard, icon: <ChartBarIcon className="w-5 h-5" /> },
        { view: View.MedChat, label: t.sidebar.medchat, icon: <SparklesIcon className="w-5 h-5" /> },
        { view: View.SymptomChecker, label: t.sidebar.symptomChecker, icon: <QuestionMarkCircleIcon className="w-5 h-5" /> },
        { view: View.FindDoctor, label: t.sidebar.findDoctor, icon: <SearchIcon className="w-5 h-5" /> },
        { view: View.HealthRecords, label: t.sidebar.healthRecords, icon: <DocumentTextIcon className="w-5 h-5" /> },
    ];

    const pharmacyNav = [
        { view: View.PharmacyDashboard, label: t.sidebar.dashboard, icon: <ChartBarIcon className="w-5 h-5" /> },
        { view: View.Inventory, label: t.sidebar.inventory, icon: <CollectionIcon className="w-5 h-5" /> },
        { view: View.PrescriptionQueue, label: t.sidebar.prescriptionQueue, icon: <ClipboardListIcon className="w-5 h-5" /> },
    ];

    let navItems: { view: View, label: string, icon: React.ReactNode }[] = [];
    if (user.role === UserRole.Doctor) navItems = doctorNav;
    if (user.role === UserRole.Patient) navItems = patientNav;
    if (user.role === UserRole.Pharmacy) navItems = pharmacyNav;

    const commonNav = [
        { view: View.Profile, label: t.sidebar.profile, icon: <UserCircleIcon className="w-5 h-5" /> },
        { view: View.Settings, label: t.sidebar.settings, icon: <CogIcon className="w-5 h-5" /> },
    ];

    return (
        <>
            <div className={`fixed inset-0 bg-gray-900 bg-opacity-30 z-30 lg:hidden ${sidebarOpen ? 'block' : 'hidden'}`} />
            <aside className={`fixed top-0 left-0 w-64 bg-white h-full z-40 transform ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0 lg:flex-shrink-0`}>
                <div className="flex flex-col h-full border-r">
                    <div className="flex items-center justify-center h-16 border-b">
                        <h1 className="text-2xl font-bold text-blue-600">Arogya Sethu</h1>
                    </div>
                    <nav className="flex-1 flex flex-col px-4 py-6">
                        <div className="flex-grow space-y-2">
                            {navItems.map(item => (
                                <NavLink
                                    key={item.view}
                                    icon={item.icon}
                                    label={item.label}
                                    isActive={activeView === item.view}
                                    onClick={() => setActiveView(item.view)}
                                />
                            ))}
                        </div>
                         <div className="space-y-2 pt-4 mt-4 border-t border-gray-200">
                            {commonNav.map(item => (
                                <NavLink
                                    key={item.view}
                                    icon={item.icon}
                                    label={item.label}
                                    isActive={activeView === item.view}
                                    onClick={() => setActiveView(item.view)}
                                />
                            ))}
                            <button
                                onClick={onLogout}
                                className="w-full flex items-center px-4 py-2.5 text-sm font-medium rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                            >
                                <LogoutIcon className="w-5 h-5" />
                                <span className="ml-3">{t.sidebar.logout}</span>
                            </button>
                        </div>
                    </nav>
                </div>
            </aside>
        </>
    );
};