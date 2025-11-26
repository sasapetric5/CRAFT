import React from 'react';

const LeadCapture = ({ onUpdate, onBack }: { onUpdate: (data: any) => void; onBack: () => void; quiz: any; }) => {
    return (
        <div className="text-center p-8 animate-fade-in">
            <h2 className="text-2xl font-bold font-heading">📥 Lead Capture (Coming Soon)</h2>
            <p className="text-text-secondary dark:text-d-text-secondary mt-2">Configure a form to capture leads before showing the results.</p>
            <div className="flex justify-between items-center mt-8 max-w-sm mx-auto">
                <button onClick={onBack} className="px-4 py-2 font-semibold text-sm rounded-lg hover:bg-base-200 dark:hover:bg-d-base-200">← Back</button>
                <button onClick={() => onUpdate({})} className="px-6 py-3 font-semibold rounded-xl bg-brand-primary text-white hover:bg-brand-primary/90">Skip and Publish →</button>
            </div>
        </div>
    );
}

export default LeadCapture;
