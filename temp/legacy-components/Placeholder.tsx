import React from 'react';

interface PlaceholderProps {
    title: string;
    t: any;
}

export const Placeholder: React.FC<PlaceholderProps> = ({ title, t }) => {
    return (
        <div className="p-4 sm:p-6">
            <div className="mb-6">
                <h2 className="text-2xl font-bold text-gray-800">{title}</h2>
                <p className="text-gray-500">{t.underDevelopment}</p>
            </div>
            <div className="text-center py-20 bg-white rounded-lg shadow-sm">
                <h3 className="text-lg font-semibold text-gray-700">
                    {t.comingSoon}
                </h3>
                <p className="mt-1 text-gray-500">
                    The {title} page is being built and will be available shortly.
                </p>
            </div>
        </div>
    );
}
