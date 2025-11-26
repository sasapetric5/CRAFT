import React, { useState, useCallback } from 'react';
import type { Module } from '../types';
import { generateContent } from '../services/geminiService';
import { addToQueue } from '../services/offlineService';
import CopyIcon from './icons/CopyIcon';
import ChevronDownIcon from './icons/ChevronDownIcon';
import ToneSelector from './ToneSelector';

interface ModuleViewProps {
  module: Module;
  usesLeft: number | 'Unlimited';
  decrementUse: () => void;
  isPremium: boolean;
}

type Category = 'Electronics' | 'Fashion' | 'Home' | 'Beauty' | 'Sports' | 'Other';
type PricePoint = 'Budget' | 'Mid-range' | 'Premium' | 'Luxury';

const ECOMMERCE_DESCRIPTION_PROMPT = `
You are an expert e-commerce copywriter and conversion optimization specialist. Create persuasive, SEO-optimized product descriptions that drive sales, reduce returns, and maximize average order value.

**INPUT:**
- Product Name: {PRODUCT_NAME}
- Product Category: {PRODUCT_CATEGORY}
- Target Customer: {TARGET_CUSTOMER}
- Key Features: {KEY_FEATURES}
- Unique Selling Points: {USP}
- Price Point: {PRICE_POINT}
- Tone: {SELECTED_TONES}

**COMPREHENSIVE PRODUCT DESCRIPTION CREATION:**

## 1. FULL PRODUCT COPY

**PRODUCT TITLE:**
[Your title here]

**SHORT DESCRIPTION:**
[Your hook & key benefits here as bullet points]

**PRIMARY CTA:**
[Your primary call-to-action text here]

---

**DETAILED DESCRIPTION:**
[Your detailed description with storytelling elements here]

**Key Features & Benefits:**
[Your features translated into benefits here]

**TECHNICAL SPECIFICATIONS:**
[Your technical specifications in a clear format here]

---

**SOCIAL PROOF SECTION:**
[Your social proof elements like reviews and awards here]

---

**WHAT'S INCLUDED:**
[Your list of what's in the box here]

---

**PURCHASE WITH CONFIDENCE:**
[Your risk reduction elements like guarantees and warranties here]

**FINAL CTAs:**
[Your final CTAs here]

---

**CROSS-SELLING:**
[Your cross-selling and upselling recommendations here]

---

**PERFORMANCE PREDICTION:**
- Conversion Probability: [X]%
- Average Order Value Impact: [Y]%
- Return Rate Risk: [Z]%
- Customer Satisfaction: [W]%
`;

interface ParsedOutput {
    title: string;
    shortDescription: string;
    primaryCta: string;
    detailedDescription: string;
    featuresAndBenefits: string;
    technicalSpecifications: string;
    socialProof: string;
    whatIsIncluded: string;
    purchaseConfidence: string;
    finalCtas: string;
    crossSelling: string;
    performancePrediction: string;
}

const Accordion: React.FC<{ title: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean }> = ({ title, children, defaultOpen = false }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="bg-base-200 dark:bg-d-base-200 rounded-lg border border-base-300 dark:border-d-base-300 overflow-hidden">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex justify-between items-center p-4 text-left hover:bg-base-300/50 dark:hover:bg-d-base-300/50 transition-colors"
        aria-expanded={isOpen}
      >
        <h3 className="font-semibold text-text-primary dark:text-d-text-primary flex items-center gap-3">{title}</h3>
        <ChevronDownIcon className={`h-5 w-5 text-text-secondary dark:text-d-text-secondary transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      {isOpen && (
        <div className="p-4 border-t border-base-300 dark:border-d-base-300 text-text-secondary dark:text-d-text-secondary leading-relaxed animate-fade-in text-sm">
          {children}
        </div>
      )}
    </div>
  );
};


const EcommerceDescriptionView: React.FC<ModuleViewProps> = ({ module, usesLeft, decrementUse }) => {
    const [productName, setProductName] = useState('');
    const [productCategory, setProductCategory] = useState<Category>('Electronics');
    const [targetCustomer, setTargetCustomer] = useState('');
    const [keyFeatures, setKeyFeatures] = useState('');
    const [usp, setUsp] = useState('');
    const [pricePoint, setPricePoint] = useState<PricePoint>('Mid-range');
    const [tones, setTones] = useState<string[]>([]);
    
    const [output, setOutput] = useState('');
    const [parsedOutput, setParsedOutput] = useState<ParsedOutput | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isQueued, setIsQueued] = useState(false);
    const [isToneSelectorOpen, setIsToneSelectorOpen] = useState(false);
    
    const canGenerate = (usesLeft === 'Unlimited' || usesLeft > 0) && productName.trim() && keyFeatures.trim();
    
    const parseOutput = useCallback((text: string): ParsedOutput | null => {
        try {
            const getSection = (start: string, end: string) => {
                const regex = new RegExp(`${start}([\\s\\S]*?)(?=${end}|$)`, 'im');
                const match = text.match(regex);
                return match ? match[1].trim() : '';
            };
            
            return {
                title: getSection('\\*\\*PRODUCT TITLE:\\*\\*', '\\*\\*SHORT DESCRIPTION:\\*\\*'),
                shortDescription: getSection('\\*\\*SHORT DESCRIPTION:\\*\\*', '\\*\\*PRIMARY CTA:\\*\\*'),
                primaryCta: getSection('\\*\\*PRIMARY CTA:\\*\\*', '---'),
                detailedDescription: getSection('---[\\s\\S]*?\\*\\*DETAILED DESCRIPTION:\\*\\*', '\\*\\*Key Features & Benefits:\\*\\*'),
                featuresAndBenefits: getSection('\\*\\*Key Features & Benefits:\\*\\*', '\\*\\*TECHNICAL SPECIFICATIONS:\\*\\*'),
                technicalSpecifications: getSection('\\*\\*TECHNICAL SPECIFICATIONS:\\*\\*', '---'),
                socialProof: getSection('---[\\s\\S]*?\\*\\*SOCIAL PROOF SECTION:\\*\\*', '---'),
                whatIsIncluded: getSection('---[\\s\\S]*?\\*\\*WHAT\'S INCLUDED:\\*\\*', '---'),
                purchaseConfidence: getSection('---[\\s\\S]*?\\*\\*PURCHASE WITH CONFIDENCE:\\*\\*', '\\*\\*FINAL CTAs:\\*\\*'),
                finalCtas: getSection('\\*\\*FINAL CTAs:\\*\\*', '---'),
                crossSelling: getSection('---[\\s\\S]*?\\*\\*CROSS-SELLING:\\*\\*', '---'),
                performancePrediction: getSection('---[\\s\\S]*?\\*\\*PERFORMANCE PREDICTION:\\*\\*', '$'),
            };
        } catch (e) {
            console.error("Failed to parse E-commerce output:", e);
            return null;
        }
    }, []);

    const getPrompt = useCallback(() => {
        return ECOMMERCE_DESCRIPTION_PROMPT
            .replace('{PRODUCT_NAME}', productName)
            .replace('{PRODUCT_CATEGORY}', productCategory)
            .replace('{TARGET_CUSTOMER}', targetCustomer)
            .replace('{KEY_FEATURES}', keyFeatures)
            .replace('{USP}', usp)
            .replace('{PRICE_POINT}', pricePoint)
            .replace('{SELECTED_TONES}', tones.length > 0 ? tones.join(', ') : 'Not specified');
    }, [productName, productCategory, targetCustomer, keyFeatures, usp, pricePoint, tones]);

    const handleGenerate = useCallback(async () => {
        if (!canGenerate) return;
        setIsLoading(true);
        setError(null);
        setOutput('');
        setParsedOutput(null);
        setIsQueued(false);

        const prompt = getPrompt();

        if (!navigator.onLine) {
            try {
                if (Notification.permission !== 'granted') await Notification.requestPermission();
                await addToQueue({ prompt, moduleName: module.name });
                setIsQueued(true);
            } catch (queueError) {
                setError("Could not save request for offline processing.");
            } finally {
                setIsLoading(false);
            }
            return;
        }

        try {
            const result = await generateContent(prompt);
            setOutput(result);
            setParsedOutput(parseOutput(result));
            if (usesLeft !== 'Unlimited') decrementUse();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'An unknown error occurred');
        } finally {
            setIsLoading(false);
        }
    }, [canGenerate, getPrompt, decrementUse, usesLeft, module.name, parseOutput]);

    const formatContent = (text: string): { __html: string } => {
        if (!text) return { __html: '' };
        return { __html: text
            .replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold text-text-primary dark:text-d-text-primary">$1</strong>')
            .replace(/•\s*(.*$)/gm, '<li class="ml-4 list-disc">$1</li>')
            .replace(/\n/g, '<br />')
            .replace(/<br \/>\s*<li/g, '<li')
        };
    };
    
    const commonTextareaClasses = "w-full min-h-[120px] p-4 bg-base-200 dark:bg-d-base-200 border border-base-300 dark:border-d-base-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-primary text-text-primary dark:text-d-text-primary transition-colors";
    const commonInputClasses = "w-full p-2 bg-base-200 dark:bg-d-base-200 border border-base-300 dark:border-d-base-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-primary text-text-primary dark:text-d-text-primary transition-colors";
    const commonLabelClasses = "block text-sm font-medium text-text-secondary dark:text-d-text-secondary mb-1";

    return (
        <>
        <div className="max-w-7xl mx-auto flex flex-col gap-8 animate-fade-in">
            <div className="text-center">
                <h2 className="text-3xl font-bold text-text-primary dark:text-d-text-primary font-heading">{module.name}</h2>
                <p className="text-md text-text-secondary dark:text-d-text-secondary mt-2">{module.description}</p>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className={commonLabelClasses}>Product Name</label>
                            <input value={productName} onChange={e => setProductName(e.target.value)} placeholder="e.g., Quantum Headphones X1" className={commonInputClasses} />
                        </div>
                        <div>
                            <label className={commonLabelClasses}>Product Category</label>
                            <select value={productCategory} onChange={e => setProductCategory(e.target.value as Category)} className={commonInputClasses}>
                                <option>Electronics</option><option>Fashion</option><option>Home</option><option>Beauty</option><option>Sports</option><option>Other</option>
                            </select>
                        </div>
                    </div>
                    <textarea value={keyFeatures} onChange={e => setKeyFeatures(e.target.value)} placeholder="Key Features (list them, e.g., 40mm drivers, 30hr battery, IPX7 waterproof)" className={commonTextareaClasses} />
                    
                    <div className="bg-base-200/50 dark:bg-d-base-200/50 p-4 rounded-lg space-y-4 border border-base-300 dark:border-d-base-300">
                       <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className={commonLabelClasses}>Target Customer</label>
                                <input value={targetCustomer} onChange={e => setTargetCustomer(e.target.value)} placeholder="e.g., Commuters, fitness enthusiasts" className={commonInputClasses} />
                            </div>
                            <div>
                                <label className={commonLabelClasses}>Price Point</label>
                                <select value={pricePoint} onChange={e => setPricePoint(e.target.value as PricePoint)} className={commonInputClasses}>
                                    <option>Mid-range</option><option>Budget</option><option>Premium</option><option>Luxury</option>
                                </select>
                            </div>
                       </div>
                       <div>
                            <label className={commonLabelClasses}>Unique Selling Points (USP)</label>
                            <input value={usp} onChange={e => setUsp(e.target.value)} placeholder="e.g., Industry-leading noise cancellation" className={commonInputClasses} />
                        </div>
                    </div>

                    <button onClick={() => setIsToneSelectorOpen(true)} className="bg-base-200 dark:bg-d-base-200 border border-base-300 dark:border-d-base-300 rounded-lg p-4 w-full text-left hover:border-brand-primary/50 transition-colors">
                        <div className="flex justify-between items-center"><div className="flex items-center gap-2"><span role="img" aria-label="palette emoji" className="text-xl">🎨</span><h3 className="font-semibold text-text-primary dark:text-d-text-primary">Tone Control</h3></div><div className="text-sm font-medium bg-base-300 dark:bg-d-base-300 px-3 py-1.5 rounded-full text-text-secondary dark:text-d-text-secondary"><span className="font-bold text-text-primary dark:text-d-text-primary">{tones.length}</span> / 3</div></div>
                    </button>
                    
                    <button onClick={handleGenerate} disabled={isLoading || !canGenerate} className="w-full flex justify-center items-center px-6 py-3 border border-transparent text-base font-medium rounded-xl shadow-sm text-white bg-brand-primary hover:bg-gradient-to-r hover:from-brand-primary hover:to-accent disabled:bg-base-300 dark:disabled:bg-d-base-300 disabled:cursor-not-allowed disabled:text-text-secondary dark:disabled:text-d-text-secondary transition-all duration-300">
                        {isLoading ? <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> : null}
                        {isLoading ? 'Writing Copy...' : (isQueued ? 'Request Queued' : 'Create Description')}
                    </button>
                    {isQueued && <p className="text-center text-accent text-sm mt-2">You're offline. Request will be processed when you reconnect.</p>}
                    {!canGenerate && !isQueued && productName.trim() && <p className="text-center text-yellow-500 text-sm mt-2">Please fill in Product Name and Key Features.</p>}
                </div>
                <div className="bg-base-100 dark:bg-d-base-100 rounded-lg p-4 min-h-[500px] overflow-y-auto shadow-inner relative">
                    {isLoading && <p className="text-text-secondary dark:text-d-text-secondary text-center p-8">Crafting your expert product description...</p>}
                    {!isLoading && !output && <p className="text-text-secondary dark:text-d-text-secondary text-center p-8">Your persuasive product description will appear here.</p>}
                    {parsedOutput ? (
                        <div className="space-y-6">
                            <h1 className="text-2xl font-bold font-heading text-text-primary dark:text-d-text-primary">{parsedOutput.title}</h1>
                            <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={formatContent(parsedOutput.shortDescription)} />
                             <button className="w-full bg-brand-primary text-white font-bold py-3 px-4 rounded-lg hover:bg-accent transition-colors">{parsedOutput.primaryCta}</button>
                            <hr className="border-base-300 dark:border-d-base-300"/>

                            <div className="space-y-4">
                               <Accordion title={<>📝 <span className="ml-2">Detailed Description</span></>} defaultOpen={true}>
                                  <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={formatContent(parsedOutput.detailedDescription)} />
                               </Accordion>
                                <Accordion title={<>✨ <span className="ml-2">Key Features & Benefits</span></>} defaultOpen={true}>
                                  <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={formatContent(parsedOutput.featuresAndBenefits)} />
                               </Accordion>
                               <Accordion title={<>📊 <span className="ml-2">Technical Specifications</span></>}>
                                  <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={formatContent(parsedOutput.technicalSpecifications)} />
                               </Accordion>
                               <Accordion title={<>⭐ <span className="ml-2">Social Proof</span></>}>
                                  <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={formatContent(parsedOutput.socialProof)} />
                               </Accordion>
                                <Accordion title={<>🎁 <span className="ml-2">What's Included</span></>}>
                                  <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={formatContent(parsedOutput.whatIsIncluded)} />
                               </Accordion>
                                <Accordion title={<>🛡️ <span className="ml-2">Purchase with Confidence</span></>}>
                                  <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={formatContent(parsedOutput.purchaseConfidence)} />
                               </Accordion>
                               <Accordion title={<>🛒 <span className="ml-2">Cross-Selling</span></>}>
                                  <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={formatContent(parsedOutput.crossSelling)} />
                               </Accordion>
                                <Accordion title={<>📈 <span className="ml-2">Performance Prediction</span></>}>
                                  <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={formatContent(parsedOutput.performancePrediction)} />
                               </Accordion>
                            </div>
                        </div>
                    ) : ( !isLoading && output && <div className="p-2"><h3 className="text-lg font-semibold text-error mb-2">Could not parse AI response.</h3><p className="text-sm text-text-secondary dark:text-d-text-secondary mb-4">Displaying raw output:</p><pre className="whitespace-pre-wrap text-xs">{output}</pre></div> )}
                </div>
            </div>
            {error && <div className="max-w-7xl mx-auto mt-6 text-center bg-error/20 text-error p-4 rounded-lg">{error}</div>}
        </div>
        <ToneSelector isOpen={isToneSelectorOpen} onClose={() => setIsToneSelectorOpen(false)} selectedTones={tones} onTonesChange={setTones} />
        </>
    );
};

export default EcommerceDescriptionView;
