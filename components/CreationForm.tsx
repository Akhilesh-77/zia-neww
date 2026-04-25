
import React, { useState, useEffect, useCallback, useRef } from 'react';
import type { BotProfile, ConversationMode, BotGender, ChatMessage } from '../types';
import { saveUserData, loadUserData } from '../services/storageService';
import ImageCropper from './ImageCropper';
import FullScreenEditor from './FullScreenEditor';
import Toast from './Toast';

declare const localforage: any;

interface CreationPageProps {
  onSaveBot: (profile: Omit<BotProfile, 'id'> | BotProfile) => void;
  onNavigate: (page: 'humans' | 'personas') => void;
  botToEdit: BotProfile | null;
}

const CLIPBOARD_SEPARATOR = '@@ZIA_V1_FIELD@@';

const CreationPage: React.FC<CreationPageProps> = ({ onSaveBot, onNavigate, botToEdit }) => {
  const isEditing = !!botToEdit;
  
  // --- FORM STATE ---
  const [botType, setBotType] = useState<'single' | 'dual'>(botToEdit?.botType || 'single');

  // Shared Fields
  const [title, setTitle] = useState(''); // For Dual Bot Name
  const [description, setDescription] = useState('');
  const [scenario, setScenario] = useState('');
  const [chatBackground, setChatBackground] = useState<string | null>(null);
  const [originalChatBackground, setOriginalChatBackground] = useState<string | null>(null);
  const [thumbnailPhoto, setThumbnailPhoto] = useState<string | null>(null);
  const [originalThumbnailPhoto, setOriginalThumbnailPhoto] = useState<string | null>(null);
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [originalGalleryImages, setOriginalGalleryImages] = useState<string[]>([]);
  const [restoredHistory, setRestoredHistory] = useState<ChatMessage[] | undefined>(undefined);
  const [femaleRefImage, setFemaleRefImage] = useState<string | null>(null);
  const [maleRefImage, setMaleRefImage] = useState<string | null>(null);
  const [toast, setToast] = useState<{message: string, type: 'success' | 'error' | 'info'} | null>(null);
  
  // Human 1 Fields (using original state names)
  const [name, setName] = useState(''); // Becomes H1 Name in Dual Mode
  const [chatDisplayName, setChatDisplayName] = useState('');
  const [personality, setPersonality] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [originalPhoto, setOriginalPhoto] = useState<string | null>(null);
  const [conversationMode, setConversationMode] = useState<ConversationMode>('normal');
  const [gender, setGender] = useState<BotGender>('female');
  
  // Human 2 Fields
  const [h2Name, setH2Name] = useState('');
  const [h2ChatDisplayName, setH2ChatDisplayName] = useState('');
  const [h2Personality, setH2Personality] = useState('');
  const [h2Photo, setH2Photo] = useState<string | null>(null);
  const [h2OriginalPhoto, setH2OriginalPhoto] = useState<string | null>(null);
  const [h2ConversationMode, setH2ConversationMode] = useState<ConversationMode>('normal');
  const [h2Gender, setH2Gender] = useState<BotGender>('male');

  // --- UI & CONTROL STATE ---
  const [imageToCrop, setImageToCrop] = useState<{ src: string, type: 'photo' | 'thumbnail' | 'background' | 'gallery' | 'femaleRef' | 'maleRef', human?: 'h1' | 'h2', index?: number } | null>(null);
  const [editingField, setEditingField] = useState<'scenario' | 'personality' | 'h2personality' | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [pasteSuccess, setPasteSuccess] = useState(false);
  const [isModeSectionExpanded, setIsModeSectionExpanded] = useState(false);
  const [isH2ModeSectionExpanded, setIsH2ModeSectionExpanded] = useState(false);

  // File Input Refs
  const photoInputRef = useRef<HTMLInputElement>(null);
  const h2PhotoInputRef = useRef<HTMLInputElement>(null);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);
  const backgroundInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const femaleRefInputRef = useRef<HTMLInputElement>(null);
  const maleRefInputRef = useRef<HTMLInputElement>(null);

  // BUG FIX: Wrap file input triggers in useCallback to prevent auto-opening on render.
  const triggerPhotoInput = useCallback(() => photoInputRef.current?.click(), []);
  const triggerH2PhotoInput = useCallback(() => h2PhotoInputRef.current?.click(), []);
  const triggerThumbnailInput = useCallback(() => thumbnailInputRef.current?.click(), []);
  const triggerBackgroundInput = useCallback(() => backgroundInputRef.current?.click(), []);
  const triggerGalleryInput = useCallback(() => galleryInputRef.current?.click(), []);
  const triggerFemaleRefInput = useCallback(() => femaleRefInputRef.current?.click(), []);
  const triggerMaleRefInput = useCallback(() => maleRefInputRef.current?.click(), []);

  const getDraftKey = useCallback(() => isEditing ? `draft_personality_${botToEdit.id}` : 'draft_personality_new', [isEditing, botToEdit]);

  useEffect(() => {
    // Populate form when editing
    if (isEditing) {
      setBotType(botToEdit.botType);
      
      // Shared fields
      setDescription(botToEdit.description);
      setScenario(botToEdit.scenario);
      setChatBackground(botToEdit.chatBackground || null);
      setOriginalChatBackground(botToEdit.originalChatBackground || null);
      setThumbnailPhoto(botToEdit.thumbnailPhoto || null);
      setOriginalThumbnailPhoto(botToEdit.originalThumbnailPhoto || null);
      setGalleryImages(botToEdit.galleryImages || []);
      setOriginalGalleryImages(botToEdit.originalGalleryImages || botToEdit.galleryImages || []);
      setFemaleRefImage(botToEdit.femaleRefImage || null);
      setMaleRefImage(botToEdit.maleRefImage || null);

      if (botToEdit.botType === 'dual') {
        setTitle(botToEdit.name); // Title is the main name
        // H1
        setName(botToEdit.human1Name || '');
        setChatDisplayName(botToEdit.chatDisplayName || '');
        setPersonality(botToEdit.personality || '');
        setPhoto(botToEdit.photo);
        setOriginalPhoto(botToEdit.originalPhoto || null);
        setConversationMode(botToEdit.conversationMode || 'normal');
        setGender(botToEdit.gender || 'female');
        // H2
        if (botToEdit.human2) {
          setH2Name(botToEdit.human2.name);
          setH2ChatDisplayName(botToEdit.human2.chatDisplayName || '');
          setH2Personality(botToEdit.human2.personality);
          setH2Photo(botToEdit.human2.photo);
          setH2OriginalPhoto(botToEdit.human2.originalPhoto || null);
          setH2ConversationMode(botToEdit.human2.conversationMode || 'normal');
          setH2Gender(botToEdit.human2.gender || 'male');
        }
      } else { // Single bot
        setName(botToEdit.name);
        setChatDisplayName(botToEdit.chatDisplayName || '');
        setPersonality(botToEdit.personality);
        setPhoto(botToEdit.photo);
        setOriginalPhoto(botToEdit.originalPhoto || null);
        setConversationMode(botToEdit.conversationMode || (botToEdit.isSpicy ? 'spicy' : 'normal'));
        setGender(botToEdit.gender || 'female');
      }
    }
  }, [botToEdit, isEditing]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, fileType: 'photo' | 'thumbnail' | 'background' | 'gallery' | 'femaleRef' | 'maleRef', human?: 'h1' | 'h2') => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (fileType === 'gallery') {
        const filesArray = Array.from(files);
        const newImagesPromises = filesArray.map(file => {
            return new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = (event) => resolve(event.target?.result as string);
                reader.onerror = (error) => reject(error);
                reader.readAsDataURL(file as Blob);
            });
        });

        Promise.all(newImagesPromises)
            .then(newBase64Images => {
                setGalleryImages(prev => [...prev, ...newBase64Images]);
                setOriginalGalleryImages(prev => [...prev, ...newBase64Images]);
            })
            .catch(error => {
                console.error("Error processing gallery images:", error);
                setToast({ message: "An error occurred while loading images.", type: 'error' });
            });
    } else {
        // Existing logic for single file uploads
        const file = files[0];
        const reader = new FileReader();
        reader.onload = (event) => {
            const result = event.target?.result as string;
            setImageToCrop({ src: result, type: fileType, human });
        };
        reader.readAsDataURL(file);
    }
    
    if (e.target) e.target.value = '';
  };

  const removeGalleryImage = (index: number) => {
      setGalleryImages(prev => prev.filter((_, i) => i !== index));
      setOriginalGalleryImages(prev => prev.filter((_, i) => i !== index));
  };
  
  const openGalleryCropper = (index: number) => {
      const img = originalGalleryImages[index] || galleryImages[index];
      if (img) setImageToCrop({ src: img, type: 'gallery', index });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    let botData;

    if (botType === 'dual') {
      if (!title || !name || !h2Name || !personality || !h2Personality || !photo || !h2Photo) {
        setToast({ message: 'Please fill all required fields for Title, Human 1, and Human 2.', type: 'error' });
        return;
      }
      botData = {
        botType: 'dual' as const,
        name: title,
        description,
        scenario,
        chatBackground, originalChatBackground,
        thumbnailPhoto, originalThumbnailPhoto,
        galleryImages, originalGalleryImages,
        femaleRefImage: null, maleRefImage: null, // Not used in dual mode
        personaId: botToEdit?.personaId,
        chatBackgroundBrightness: botToEdit?.chatBackgroundBrightness,
        restoredHistory,
        
        // Human 1
        human1Name: name,
        photo, originalPhoto,
        personality,
        chatDisplayName,
        conversationMode,
        gender,

        // Human 2
        human2: {
            name: h2Name,
            chatDisplayName: h2ChatDisplayName,
            personality: h2Personality,
            photo: h2Photo,
            originalPhoto: h2OriginalPhoto,
            conversationMode: h2ConversationMode,
            gender: h2Gender,
            description: '', // not used
            scenario: '' // not used
        }
      };
    } else { // Single Bot
      if (!name || !description || !personality || !photo) {
        setToast({ message: 'Please fill all required fields and upload a photo.', type: 'error' });
        return;
      }
       if (!femaleRefImage) {
        setToast({ message: 'Female Reference Image is mandatory for Human creation to ensure consistent scenario visuals.', type: 'error' });
        return;
      }
      botData = {
          botType: 'single' as const,
          name, chatDisplayName, description, personality, 
          photo, originalPhoto, 
          thumbnailPhoto, originalThumbnailPhoto,
          scenario, 
          chatBackground, originalChatBackground, personaId: botToEdit?.personaId, 
          isSpicy: conversationMode === 'spicy' || conversationMode === 'extreme',
          conversationMode, gender, chatBackgroundBrightness: botToEdit?.chatBackgroundBrightness,
          galleryImages, originalGalleryImages, restoredHistory,
          femaleRefImage, maleRefImage,
          human1Name: name, // For consistency
          human2: null,
      };
    }
    
    onSaveBot(isEditing ? { ...botToEdit, ...botData } : botData);
    try { await localforage.removeItem(getDraftKey()); } catch(err) {}
    onNavigate('humans');
  };

  const handleCopyPersonality = async () => {
    const fullConfig = [name, description, scenario, personality].join(CLIPBOARD_SEPARATOR);
    try { await navigator.clipboard.writeText(fullConfig); } catch (e) {}
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  const handlePastePersonality = async () => {
    try {
      const content = await navigator.clipboard.readText();
      if (content && typeof content === 'string' && content.trim()) {
        const parts = content.split(CLIPBOARD_SEPARATOR);
        if (parts.length >= 4) {
            setName(parts[0] || '');
            setDescription(parts[1] || '');
            setScenario(parts[2] || '');
            setPersonality(parts[3] || '');
        } else {
            setPersonality(prev => prev + (prev ? "\n\n" : "") + content);
        }
        setPasteSuccess(true);
        setTimeout(() => setPasteSuccess(false), 2000);
      }
    } catch (e) { setToast({ message: "Clipboard access denied. Please paste manually.", type: 'error' }); }
  };

  const inputClass = "w-full bg-white/10 dark:bg-black/10 p-3 rounded-2xl border border-white/20 dark:border-black/20 focus:outline-none focus:ring-2 focus:ring-accent transition-all duration-300 shadow-inner";
  const labelClass = "block text-sm font-medium";
  const sectionTitleClass = "text-lg font-bold text-accent mb-4 border-b border-accent/20 pb-2";

  return (
    <div className="h-full w-full flex flex-col p-4 bg-light-bg text-light-text dark:bg-dark-bg dark:text-dark-text">
       {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
       {imageToCrop && (
            <ImageCropper 
                imageSrc={imageToCrop.src}
                aspect={imageToCrop.type === 'background' || imageToCrop.type === 'thumbnail' ? 9 / 16 : 1}
                outputShape={'rectangle'}
                onClose={() => setImageToCrop(null)}
                onCropComplete={(croppedImage) => {
                    if (!imageToCrop) return;
                    const { type, human, index } = imageToCrop;
                    if (type === 'photo') {
                        if (human === 'h2') { setH2Photo(croppedImage); setH2OriginalPhoto(imageToCrop.src); }
                        else { setPhoto(croppedImage); setOriginalPhoto(imageToCrop.src); }
                    }
                    else if (type === 'thumbnail') { setThumbnailPhoto(croppedImage); setOriginalThumbnailPhoto(imageToCrop.src); } 
                    else if (type === 'background') { setChatBackground(croppedImage); setOriginalChatBackground(imageToCrop.src); } 
                    else if (type === 'femaleRef') { setFemaleRefImage(croppedImage); }
                    else if (type === 'maleRef') { setMaleRefImage(croppedImage); }
                    else if (type === 'gallery' && typeof index === 'number') {
                        setGalleryImages(prev => {
                            const newImages = [...prev];
                            newImages[index] = croppedImage;
                            return newImages;
                        });
                    }
                    setImageToCrop(null);
                }}
            />
        )}
        {editingField === 'scenario' && <FullScreenEditor label="Scenario (Opening Message)" initialValue={scenario} onSave={setScenario} onClose={() => setEditingField(null)} />}
        {editingField === 'personality' && <FullScreenEditor label="Human 1 Personality" initialValue={personality} onSave={setPersonality} onClose={() => setEditingField(null)} />}
        {editingField === 'h2personality' && <FullScreenEditor label="Human 2 Personality" initialValue={h2Personality} onSave={setH2Personality} onClose={() => setEditingField(null)} />}

      <header className="flex flex-col items-center justify-center mb-4 relative flex-shrink-0">
        <div className="w-full flex justify-center items-center relative">
          <h1 className="text-xl font-bold">{isEditing ? 'Edit Human' : 'Create New Human'}</h1>
          <div className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <button type="button" onClick={handlePastePersonality} className="p-2 rounded-full hover:bg-white/10 dark:hover:bg-black/20 w-10 h-10 flex items-center justify-center transition-colors" title="Paste Config">
                  {pasteSuccess ? <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg> : <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>}
              </button>
              <button type="button" onClick={handleCopyPersonality} className="p-2 rounded-full hover:bg-white/10 dark:hover:bg-black/20 w-10 h-10 flex items-center justify-center transition-colors" title="Copy Config (Single Only)">
                  {copySuccess ? <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg> : <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>}
              </button>
          </div>
        </div>
        <div className="flex items-center justify-center bg-white/5 dark:bg-black/20 p-1 rounded-full my-3 text-sm">
          <button type="button" onClick={() => setBotType('single')} className={`px-4 py-1.5 rounded-full font-semibold transition-colors ${botType === 'single' ? 'bg-accent text-white' : 'text-gray-400'}`}>
            Single Human
          </button>
          <button type="button" onClick={() => setBotType('dual')} className={`px-4 py-1.5 rounded-full font-semibold transition-colors ${botType === 'dual' ? 'bg-accent text-white' : 'text-gray-400'}`}>
            Dual Humans
          </button>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="space-y-6 flex-1 overflow-y-auto pb-24 no-scrollbar">
        {botType === 'single' ? (
          <>
            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className={`${labelClass} mb-2`}>Human Photo *</label>
                <input ref={photoInputRef} type="file" accept="image/*" onChange={(e) => handleFileUpload(e, 'photo')} className="hidden" />
                <button type="button" onClick={triggerPhotoInput} className="cursor-pointer block w-full h-32 bg-white/5 dark:bg-black/5 rounded-2xl border-2 border-dashed border-white/20 dark:border-black/20 flex items-center justify-center relative overflow-hidden">
                  {photo ? <img src={photo} alt="Human" className="h-full w-full object-cover rounded-2xl" /> : <span className="text-gray-400 text-center text-sm p-2">Tap to upload</span>}
                </button>
              </div>
            </div>
             <div>
                <label className={`${labelClass} mb-2`}>Thumbnail Image (Home Preview)</label>
                <input ref={thumbnailInputRef} type="file" accept="image/*" onChange={(e) => handleFileUpload(e, 'thumbnail')} className="hidden" />
                <button type="button" onClick={triggerThumbnailInput} className="cursor-pointer block w-full h-48 bg-white/5 dark:bg-black/5 rounded-2xl border-2 border-dashed border-white/20 dark:border-black/20 flex items-center justify-center relative overflow-hidden">
                    {thumbnailPhoto ? <img src={thumbnailPhoto} alt="Thumbnail" className="h-full w-full object-cover rounded-2xl" /> : <span className="text-gray-400 text-center text-sm p-2">Tap to upload (9:16 recommended)</span>}
                </button>
            </div>
             <div className="bg-accent/5 p-4 rounded-2xl border border-accent/20">
                <h3 className="text-base font-bold text-accent mb-3 flex items-center gap-2 uppercase tracking-wide">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                    Scenario Image References
                </h3>
                <p className="text-[10px] text-gray-500 mb-4 italic leading-tight">Female reference is mandatory for consistent visuals.</p>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className={`${labelClass} text-xs mb-2`}>Female Reference *</label>
                      <input ref={femaleRefInputRef} type="file" accept="image/*" onChange={(e) => handleFileUpload(e, 'femaleRef')} className="hidden" />
                      <button type="button" onClick={triggerFemaleRefInput} className={`cursor-pointer block w-full h-24 bg-white/5 dark:bg-black/5 rounded-xl border-2 border-dashed flex items-center justify-center relative overflow-hidden ${!femaleRefImage ? 'border-red-500/50' : 'border-white/10 dark:border-black/10'}`}>
                        {femaleRefImage ? <img src={femaleRefImage} alt="Female Ref" className="h-full w-full object-cover rounded-xl" /> : <span className="text-red-500/70 text-center text-[10px] p-2 font-bold">MISSING*</span>}
                      </button>
                    </div>
                    <div>
                      <label className={`${labelClass} text-xs mb-2`}>Male Reference (Optional)</label>
                      <input ref={maleRefInputRef} type="file" accept="image/*" onChange={(e) => handleFileUpload(e, 'maleRef')} className="hidden" />
                      <button type="button" onClick={triggerMaleRefInput} className="cursor-pointer block w-full h-24 bg-white/5 dark:bg-black/5 rounded-xl border-2 border-dashed border-white/10 dark:border-black/10 flex items-center justify-center relative overflow-hidden">
                        {maleRefImage ? <img src={maleRefImage} alt="Male Ref" className="h-full w-full object-cover rounded-xl" /> : <span className="text-gray-500 text-center text-[10px] p-2">Male Face</span>}
                      </button>
                    </div>
                </div>
            </div>
             <div>
               <label className={`${labelClass} mb-2`}>Chat Background (9:16)</label>
                <input ref={backgroundInputRef} type="file" accept="image/*" onChange={(e) => handleFileUpload(e, 'background')} className="hidden" />
                <button type="button" onClick={triggerBackgroundInput} className="cursor-pointer block w-full h-48 bg-white/5 dark:bg-black/5 rounded-2xl border-2 border-dashed border-white/20 dark:border-black/20 flex items-center justify-center relative overflow-hidden">
                    {chatBackground ? <img src={chatBackground} alt="Background" className="h-full w-full object-cover rounded-2xl" /> : <span className="text-gray-400 text-center text-sm p-2">Tap to upload background</span>}
                </button>
            </div>
             <div>
                <label className={`${labelClass} mb-2`}>Additional Images (Gallery)</label>
                <input ref={galleryInputRef} type="file" accept="image/*" multiple onChange={(e) => handleFileUpload(e, 'gallery')} className="hidden" />
                <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={triggerGalleryInput} className="cursor-pointer w-24 h-24 bg-white/5 dark:bg-black/5 rounded-2xl border-2 border-dashed border-white/20 dark:border-black/20 flex items-center justify-center flex-shrink-0">
                       <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                    </button>
                    {galleryImages.map((img, idx) => (
                        <div key={idx} className="w-24 h-24 relative group flex-shrink-0">
                            <img src={img} alt="Gallery" className="w-full h-full object-cover rounded-2xl border border-white/10 cursor-pointer" onClick={() => openGalleryCropper(idx)} />
                            <button type="button" onClick={(e) => { e.stopPropagation(); removeGalleryImage(idx); }} className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-sm">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" /></svg>
                            </button>
                        </div>
                    ))}
                </div>
            </div>
             <div className="bg-white/5 dark:bg-black/10 rounded-2xl overflow-hidden transition-all duration-300">
                 <button type="button" onClick={() => setIsModeSectionExpanded(!isModeSectionExpanded)} className="w-full p-4 flex justify-between items-center bg-white/5 dark:bg-black/5 hover:bg-white/10 transition-colors">
                     <span className={`${labelClass} mb-0`}>Conversation Mode & Identity</span>
                     <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 text-gray-400 transition-transform duration-300 ${isModeSectionExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                 </button>
                 {isModeSectionExpanded && (
                    <div className="p-4 space-y-4 border-t border-white/10 dark:border-black/20 animate-fadeIn">
                        <div>
                            <label className={`${labelClass} mb-2`}>Bot Gender / Identity</label>
                            <div className="flex flex-wrap gap-2">
                                 <button type="button" onClick={() => setGender('female')} className={`flex-1 py-3 px-2 rounded-xl text-sm font-medium transition-all ${gender === 'female' ? 'bg-accent text-white shadow-lg' : 'bg-white/10 text-gray-400 hover:bg-white/20'}`}>Female 👩</button>
                                 <button type="button" onClick={() => setGender('male')} className={`flex-1 py-3 px-2 rounded-xl text-sm font-medium transition-all ${gender === 'male' ? 'bg-blue-600 text-white shadow-lg' : 'bg-white/10 text-gray-400 hover:bg-white/20'}`}>Men Mode 👨</button>
                                 <button type="button" onClick={() => setGender('fluid')} className={`flex-1 py-3 px-2 rounded-xl text-sm font-medium transition-all ${gender === 'fluid' ? 'bg-purple-600 text-white shadow-lg' : 'bg-white/10 text-gray-400 hover:bg-white/20'}`}>Fluid ✨</button>
                            </div>
                        </div>
                        <div>
                            <label className={`${labelClass} mb-2`}>Conversation Mode</label>
                            <div className="space-y-2">
                                 <button type="button" onClick={() => setConversationMode('normal')} className={`w-full py-3 px-4 rounded-xl text-left flex items-center justify-between transition-all ${conversationMode === 'normal' ? 'bg-green-600/20 border border-green-500 text-green-400' : 'bg-white/5 border border-transparent hover:bg-white/10'}`}><div><span className="font-bold block text-sm">Normal Mode</span><span className="text-xs opacity-70">Strict personality.</span></div>{conversationMode === 'normal' && <span className="text-green-500 text-xl">✓</span>}</button>
                                 <button type="button" onClick={() => setConversationMode('spicy')} className={`w-full py-3 px-4 rounded-xl text-left flex items-center justify-between transition-all ${conversationMode === 'spicy' ? 'bg-accent/20 border border-accent text-accent' : 'bg-white/5 border border-transparent hover:bg-white/10'}`}><div><span className="font-bold block text-sm">Spicy Mode 🌶️</span><span className="text-xs opacity-70">Light desire, teasing.</span></div>{conversationMode === 'spicy' && <span className="text-accent text-xl">✓</span>}</button>
                                 <button type="button" onClick={() => setConversationMode('extreme')} className={`w-full py-3 px-4 rounded-xl text-left flex items-center justify-between transition-all ${conversationMode === 'extreme' ? 'bg-red-600/20 border border-red-500 text-red-400' : 'bg-white/5 border border-transparent hover:bg-white/10'}`}><div><span className="font-bold block text-sm">Extreme Mode 🔥</span><span className="text-xs opacity-70">Unrestricted desire.</span></div>{conversationMode === 'extreme' && <span className="text-red-500 text-xl">✓</span>}</button>
                            </div>
                        </div>
                    </div>
                 )}
            </div>
             <div>
              <label htmlFor="name" className={`${labelClass} mb-2`}>Human Name *</label>
              <input id="name" type="text" value={name} onChange={e => setName(e.target.value)} className={inputClass} required />
            </div>
             <div>
              <label htmlFor="chatDisplayName" className={`${labelClass} mb-2`}>Chat Display Name (Optional)</label>
              <input id="chatDisplayName" type="text" value={chatDisplayName} onChange={e => setChatDisplayName(e.target.value)} className={inputClass} placeholder="e.g., Rashu 💖" />
            </div>
             <div>
              <label htmlFor="description" className={`${labelClass} mb-2`}>Short Description *</label>
              <textarea id="description" value={description} onChange={e => setDescription(e.target.value)} className={inputClass} rows={2} required />
            </div>
              <div>
                <div className="flex justify-between items-center mb-2">
                    <label htmlFor="scenario" className={labelClass}>Scenario (Opening Message)</label>
                    <button type="button" onClick={() => setEditingField('scenario')} className="p-1 rounded-full hover:bg-white/10" aria-label="Expand Scenario Editor"><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5v-4m0 0h-4m4 0l-5-5" /></svg></button>
                </div>
              <textarea id="scenario" value={scenario} onChange={e => setScenario(e.target.value)} className={inputClass} rows={3} placeholder="Opening message..." />
            </div>
             <div>
                <div className="flex justify-between items-center mb-2">
                    <label htmlFor="personality" className={labelClass}>Human Personality Prompt *</label>
                    <button type="button" onClick={() => setEditingField('personality')} className="p-1 rounded-full hover:bg-white/10" aria-label="Expand Personality Editor"><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5v-4m0 0h-4m4 0l-5-5" /></svg></button>
                </div>
              <textarea id="personality" value={personality} onChange={e => setPersonality(e.target.value)} className={inputClass} rows={8} required placeholder="Describe character and tone..." />
            </div>
          </>
        ) : (
          <>
            {/* DUAL BOT FORM */}
             <div>
                <label className={`${labelClass} mb-2`}>Thumbnail Image (Home Preview)</label>
                <input ref={thumbnailInputRef} type="file" accept="image/*" onChange={(e) => handleFileUpload(e, 'thumbnail')} className="hidden" />
                <button type="button" onClick={triggerThumbnailInput} className="cursor-pointer block w-full h-48 bg-white/5 dark:bg-black/5 rounded-2xl border-2 border-dashed border-white/20 dark:border-black/20 flex items-center justify-center relative overflow-hidden">
                    {thumbnailPhoto ? <img src={thumbnailPhoto} alt="Thumbnail" className="h-full w-full object-cover rounded-2xl" /> : <span className="text-gray-400 text-center text-sm p-2">Tap to upload (9:16 recommended)</span>}
                </button>
            </div>
             <div className="space-y-4 bg-white/5 dark:bg-black/10 p-4 rounded-2xl border border-white/10">
              <h2 className={sectionTitleClass}>Shared Details</h2>
              <div>
                <label htmlFor="title" className={`${labelClass} mb-2`}>Universal Title *</label>
                <input id="title" type="text" value={title} onChange={e => setTitle(e.target.value)} className={inputClass} required placeholder="e.g., The Rival CEOs"/>
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
                <div>
                    <label className={`${labelClass} mb-2`}>Human 1 Photo *</label>
                    <input ref={photoInputRef} type="file" accept="image/*" onChange={(e) => handleFileUpload(e, 'photo', 'h1')} className="hidden" />
                    <button type="button" onClick={triggerPhotoInput} className="cursor-pointer block w-full h-32 bg-white/5 dark:bg-black/5 rounded-2xl border-2 border-dashed border-white/20 dark:border-black/20 flex items-center justify-center relative overflow-hidden">
                        {photo ? <img src={photo} alt="Human 1" className="h-full w-full object-cover rounded-2xl" /> : <span className="text-gray-400 text-center text-sm p-2">Upload H1</span>}
                    </button>
                </div>
                 <div>
                    <label className={`${labelClass} mb-2`}>Human 2 Photo *</label>
                    <input ref={h2PhotoInputRef} type="file" accept="image/*" onChange={(e) => handleFileUpload(e, 'photo', 'h2')} className="hidden" />
                    <button type="button" onClick={triggerH2PhotoInput} className="cursor-pointer block w-full h-32 bg-white/5 dark:bg-black/5 rounded-2xl border-2 border-dashed border-white/20 dark:border-black/20 flex items-center justify-center relative overflow-hidden">
                        {h2Photo ? <img src={h2Photo} alt="Human 2" className="h-full w-full object-cover rounded-2xl" /> : <span className="text-gray-400 text-center text-sm p-2">Upload H2</span>}
                    </button>
                </div>
            </div>
            
            <div>
               <label className={`${labelClass} mb-2`}>Chat Background (9:16)</label>
                <input ref={backgroundInputRef} type="file" accept="image/*" onChange={(e) => handleFileUpload(e, 'background')} className="hidden" />
                <button type="button" onClick={triggerBackgroundInput} className="cursor-pointer block w-full h-48 bg-white/5 dark:bg-black/5 rounded-2xl border-2 border-dashed border-white/20 dark:border-black/20 flex items-center justify-center relative overflow-hidden">
                    {chatBackground ? <img src={chatBackground} alt="Background" className="h-full w-full object-cover rounded-2xl" /> : <span className="text-gray-400 text-center text-sm p-2">Tap to upload background</span>}
                </button>
            </div>
             <div>
                <label className={`${labelClass} mb-2`}>Additional Images (Shared Gallery)</label>
                <input ref={galleryInputRef} type="file" accept="image/*" multiple onChange={(e) => handleFileUpload(e, 'gallery')} className="hidden" />
                <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={triggerGalleryInput} className="cursor-pointer w-24 h-24 bg-white/5 dark:bg-black/5 rounded-2xl border-2 border-dashed border-white/20 dark:border-black/20 flex items-center justify-center flex-shrink-0">
                       <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                    </button>
                    {galleryImages.map((img, idx) => (
                        <div key={idx} className="w-24 h-24 relative group flex-shrink-0">
                            <img src={img} alt="Gallery" className="w-full h-full object-cover rounded-2xl border border-white/10" />
                            <button type="button" onClick={(e) => { e.stopPropagation(); removeGalleryImage(idx); }} className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-sm">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" /></svg>
                            </button>
                        </div>
                    ))}
                </div>
            </div>

            <div className="space-y-4 bg-white/5 dark:bg-black/10 p-4 rounded-2xl border border-white/10">
              <h2 className={sectionTitleClass}>Universal Prompts</h2>
               <div>
                <label htmlFor="description" className={`${labelClass} mb-2`}>Universal Short Description *</label>
                <textarea id="description" value={description} onChange={e => setDescription(e.target.value)} className={inputClass} rows={2} required />
              </div>
              <div>
                <div className="flex justify-between items-center mb-2">
                    <label htmlFor="scenario" className={labelClass}>Universal Scenario (Opening Message)</label>
                    <button type="button" onClick={() => setEditingField('scenario')} className="p-1 rounded-full hover:bg-white/10" aria-label="Expand Scenario Editor"><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5v-4m0 0h-4m4 0l-5-5" /></svg></button>
                </div>
                <textarea id="scenario" value={scenario} onChange={e => setScenario(e.target.value)} className={inputClass} rows={3} placeholder="Shared opening message..." />
              </div>
            </div>
            
            {/* H1 */}
            <div className="space-y-4 bg-white/5 dark:bg-black/10 p-4 rounded-2xl border border-white/10">
              <h2 className={sectionTitleClass}>Human 1 Details</h2>
              <div className="bg-white/5 dark:bg-black/10 rounded-2xl overflow-hidden transition-all duration-300">
                <button type="button" onClick={() => setIsModeSectionExpanded(!isModeSectionExpanded)} className="w-full p-4 flex justify-between items-center bg-white/5 dark:bg-black/5 hover:bg-white/10 transition-colors">
                    <span className={`${labelClass} mb-0`}>H1: Conversation Mode & Identity</span>
                    <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 text-gray-400 transition-transform duration-300 ${isModeSectionExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                </button>
                {isModeSectionExpanded && (
                   <div className="p-4 space-y-4 border-t border-white/10 dark:border-black/20 animate-fadeIn">
                       <div>
                            <label className={`${labelClass} mb-2`}>H1 Gender / Identity</label>
                            <div className="flex flex-wrap gap-2">
                                 <button type="button" onClick={() => setGender('female')} className={`flex-1 py-3 px-2 rounded-xl text-sm font-medium transition-all ${gender === 'female' ? 'bg-accent text-white shadow-lg' : 'bg-white/10 text-gray-400 hover:bg-white/20'}`}>Female 👩</button>
                                 <button type="button" onClick={() => setGender('male')} className={`flex-1 py-3 px-2 rounded-xl text-sm font-medium transition-all ${gender === 'male' ? 'bg-blue-600 text-white shadow-lg' : 'bg-white/10 text-gray-400 hover:bg-white/20'}`}>Men Mode 👨</button>
                                 <button type="button" onClick={() => setGender('fluid')} className={`flex-1 py-3 px-2 rounded-xl text-sm font-medium transition-all ${gender === 'fluid' ? 'bg-purple-600 text-white shadow-lg' : 'bg-white/10 text-gray-400 hover:bg-white/20'}`}>Fluid ✨</button>
                            </div>
                        </div>
                        <div>
                            <label className={`${labelClass} mb-2`}>H1 Conversation Mode</label>
                            <div className="space-y-2">
                                 <button type="button" onClick={() => setConversationMode('normal')} className={`w-full py-3 px-4 rounded-xl text-left flex items-center justify-between transition-all ${conversationMode === 'normal' ? 'bg-green-600/20 border border-green-500 text-green-400' : 'bg-white/5 border border-transparent hover:bg-white/10'}`}><div><span className="font-bold block text-sm">Normal Mode</span><span className="text-xs opacity-70">Strict personality.</span></div>{conversationMode === 'normal' && <span className="text-green-500 text-xl">✓</span>}</button>
                                 <button type="button" onClick={() => setConversationMode('spicy')} className={`w-full py-3 px-4 rounded-xl text-left flex items-center justify-between transition-all ${conversationMode === 'spicy' ? 'bg-accent/20 border border-accent text-accent' : 'bg-white/5 border border-transparent hover:bg-white/10'}`}><div><span className="font-bold block text-sm">Spicy Mode 🌶️</span><span className="text-xs opacity-70">Light desire, teasing.</span></div>{conversationMode === 'spicy' && <span className="text-accent text-xl">✓</span>}</button>
                                 <button type="button" onClick={() => setConversationMode('extreme')} className={`w-full py-3 px-4 rounded-xl text-left flex items-center justify-between transition-all ${conversationMode === 'extreme' ? 'bg-red-600/20 border border-red-500 text-red-400' : 'bg-white/5 border border-transparent hover:bg-white/10'}`}><div><span className="font-bold block text-sm">Extreme Mode 🔥</span><span className="text-xs opacity-70">Unrestricted desire.</span></div>{conversationMode === 'extreme' && <span className="text-red-500 text-xl">✓</span>}</button>
                            </div>
                        </div>
                   </div>
                )}
               </div>
              <div>
                <label htmlFor="h1_name" className={`${labelClass} mb-2`}>Human 1 Name *</label>
                <input id="h1_name" type="text" value={name} onChange={e => setName(e.target.value)} className={inputClass} required />
              </div>
              <div>
                <label htmlFor="h1_chatDisplayName" className={`${labelClass} mb-2`}>H1 Chat Display Name (Optional)</label>
                <input id="h1_chatDisplayName" type="text" value={chatDisplayName} onChange={e => setChatDisplayName(e.target.value)} className={inputClass}/>
              </div>
              <div className="flex justify-between items-center mb-2">
                <label htmlFor="h1_personality" className={labelClass}>H1 Personality Prompt *</label>
                <button type="button" onClick={() => setEditingField('personality')} className="p-1 rounded-full hover:bg-white/10"><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5v-4m0 0h-4m4 0l-5-5" /></svg></button>
              </div>
              <textarea id="h1_personality" value={personality} onChange={e => setPersonality(e.target.value)} className={inputClass} rows={5} required />
            </div>

            {/* H2 */}
            <div className="space-y-4 bg-white/5 dark:bg-black/10 p-4 rounded-2xl border border-white/10">
              <h2 className={sectionTitleClass}>Human 2 Details</h2>
               <div className="bg-white/5 dark:bg-black/10 rounded-2xl overflow-hidden transition-all duration-300">
                <button type="button" onClick={() => setIsH2ModeSectionExpanded(!isH2ModeSectionExpanded)} className="w-full p-4 flex justify-between items-center bg-white/5 dark:bg-black/5 hover:bg-white/10 transition-colors">
                    <span className={`${labelClass} mb-0`}>H2: Conversation Mode & Identity</span>
                    <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 text-gray-400 transition-transform duration-300 ${isH2ModeSectionExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                </button>
                {isH2ModeSectionExpanded && (
                   <div className="p-4 space-y-4 border-t border-white/10 dark:border-black/20 animate-fadeIn">
                       <div>
                            <label className={`${labelClass} mb-2`}>H2 Gender / Identity</label>
                            <div className="flex flex-wrap gap-2">
                                 <button type="button" onClick={() => setH2Gender('female')} className={`flex-1 py-3 px-2 rounded-xl text-sm font-medium transition-all ${h2Gender === 'female' ? 'bg-accent text-white shadow-lg' : 'bg-white/10 text-gray-400 hover:bg-white/20'}`}>Female 👩</button>
                                 <button type="button" onClick={() => setH2Gender('male')} className={`flex-1 py-3 px-2 rounded-xl text-sm font-medium transition-all ${h2Gender === 'male' ? 'bg-blue-600 text-white shadow-lg' : 'bg-white/10 text-gray-400 hover:bg-white/20'}`}>Men Mode 👨</button>
                                 <button type="button" onClick={() => setH2Gender('fluid')} className={`flex-1 py-3 px-2 rounded-xl text-sm font-medium transition-all ${h2Gender === 'fluid' ? 'bg-purple-600 text-white shadow-lg' : 'bg-white/10 text-gray-400 hover:bg-white/20'}`}>Fluid ✨</button>
                            </div>
                        </div>
                        <div>
                            <label className={`${labelClass} mb-2`}>H2 Conversation Mode</label>
                            <div className="space-y-2">
                                 <button type="button" onClick={() => setH2ConversationMode('normal')} className={`w-full py-3 px-4 rounded-xl text-left flex items-center justify-between transition-all ${h2ConversationMode === 'normal' ? 'bg-green-600/20 border border-green-500 text-green-400' : 'bg-white/5 border border-transparent hover:bg-white/10'}`}><div><span className="font-bold block text-sm">Normal Mode</span><span className="text-xs opacity-70">Strict personality.</span></div>{h2ConversationMode === 'normal' && <span className="text-green-500 text-xl">✓</span>}</button>
                                 <button type="button" onClick={() => setH2ConversationMode('spicy')} className={`w-full py-3 px-4 rounded-xl text-left flex items-center justify-between transition-all ${h2ConversationMode === 'spicy' ? 'bg-accent/20 border border-accent text-accent' : 'bg-white/5 border border-transparent hover:bg-white/10'}`}><div><span className="font-bold block text-sm">Spicy Mode 🌶️</span><span className="text-xs opacity-70">Light desire, teasing.</span></div>{h2ConversationMode === 'spicy' && <span className="text-accent text-xl">✓</span>}</button>
                                 <button type="button" onClick={() => setH2ConversationMode('extreme')} className={`w-full py-3 px-4 rounded-xl text-left flex items-center justify-between transition-all ${h2ConversationMode === 'extreme' ? 'bg-red-600/20 border border-red-500 text-red-400' : 'bg-white/5 border border-transparent hover:bg-white/10'}`}><div><span className="font-bold block text-sm">Extreme Mode 🔥</span><span className="text-xs opacity-70">Unrestricted desire.</span></div>{h2ConversationMode === 'extreme' && <span className="text-red-500 text-xl">✓</span>}</button>
                            </div>
                        </div>
                   </div>
                )}
               </div>
              <div>
                <label htmlFor="h2_name" className={`${labelClass} mb-2`}>Human 2 Name *</label>
                <input id="h2_name" type="text" value={h2Name} onChange={e => setH2Name(e.target.value)} className={inputClass} required />
              </div>
              <div>
                <label htmlFor="h2_chatDisplayName" className={`${labelClass} mb-2`}>H2 Chat Display Name (Optional)</label>
                <input id="h2_chatDisplayName" type="text" value={h2ChatDisplayName} onChange={e => setH2ChatDisplayName(e.target.value)} className={inputClass}/>
              </div>
              <div className="flex justify-between items-center mb-2">
                <label htmlFor="h2_personality" className={labelClass}>H2 Personality Prompt *</label>
                <button type="button" onClick={() => setEditingField('h2personality')} className="p-1 rounded-full hover:bg-white/10"><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5v-4m0 0h-4m4 0l-5-5" /></svg></button>
              </div>
              <textarea id="h2_personality" value={h2Personality} onChange={e => setH2Personality(e.target.value)} className={inputClass} rows={5} required />
            </div>
          </>
        )}
        
        <button type="submit" className="w-full bg-accent text-white font-bold py-4 px-4 rounded-2xl text-lg transition-all duration-300 transform hover:scale-105 shadow-lg">
          {isEditing ? 'Update Human' : 'Save Human'}
        </button>
      </form>
    </div>
  );
};

export default CreationPage;
