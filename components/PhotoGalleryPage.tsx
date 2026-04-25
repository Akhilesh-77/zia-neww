
import React, { useState, useRef, useEffect, useCallback, useMemo, forwardRef, useImperativeHandle } from 'react';
import type { BotProfile } from '../types';

interface PhotoGalleryPageProps {
    bot: BotProfile;
    onBack: () => void;
}

const ZoomableView = forwardRef(({ src, onSingleTap }: { src: string, onSingleTap: () => void }, ref) => {
    const [scale, setScale] = useState(1);
    const [translate, setTranslate] = useState({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const gesture = useRef({
        pointers: new Map<number, { x: number, y: number }>(),
        startDist: 0,
        startScale: 1,
        startX: 0, startY: 0,
        initialTranslateX: 0, initialTranslateY: 0,
    });
    const lastTap = useRef(0);

    useImperativeHandle(ref, () => ({
        zoomIn: () => setScale(s => Math.min(s + 1, 5)),
        zoomOut: () => setScale(s => Math.max(1, s - 1)),
        reset: () => {
            setScale(1);
            setTranslate({ x: 0, y: 0 });
        }
    }));
    
    useEffect(() => { if (scale === 1) setTranslate({ x: 0, y: 0 }); }, [scale]);

    const handleTap = () => {
        const now = Date.now();
        if (now - lastTap.current < 300) { // Double tap
            setScale(s => s > 1 ? 1 : 2);
        } else { // Single tap
            onSingleTap();
        }
        lastTap.current = now;
    };

    const onPointerDown = (e: React.PointerEvent) => {
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        gesture.current.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        setIsDragging(true);
        
        const pArr = Array.from(gesture.current.pointers.values()) as { x: number; y: number }[];
        if (pArr.length === 2) {
            gesture.current.startDist = Math.hypot(pArr[0].x - pArr[1].x, pArr[0].y - pArr[1].y);
            gesture.current.startScale = scale;
        } else if (pArr.length === 1) {
            gesture.current.startX = e.clientX;
            gesture.current.startY = e.clientY;
            gesture.current.initialTranslateX = translate.x;
            gesture.current.initialTranslateY = translate.y;
        }
    };
    
    const onPointerMove = (e: React.PointerEvent) => {
        if (!isDragging) return;
        gesture.current.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const pArr = Array.from(gesture.current.pointers.values()) as { x: number; y: number }[];

        if (pArr.length >= 2) {
            const dist = Math.hypot(pArr[0].x - pArr[1].x, pArr[0].y - pArr[1].y);
            if (gesture.current.startDist > 0) {
                const newScale = Math.max(1, Math.min(gesture.current.startScale * (dist / gesture.current.startDist), 5));
                setScale(newScale);
            }
        } else if (pArr.length === 1 && scale > 1) {
            const dx = e.clientX - gesture.current.startX;
            const dy = e.clientY - gesture.current.startY;
            setTranslate({ x: gesture.current.initialTranslateX + dx, y: gesture.current.initialTranslateY + dy });
        }
    };

    const onPointerUp = (e: React.PointerEvent) => {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
        gesture.current.pointers.delete(e.pointerId);
        if (gesture.current.pointers.size === 0) setIsDragging(false);
    };
    
    const onWheel = (e: React.WheelEvent) => {
        e.preventDefault();
        const delta = e.deltaY * -0.01;
        setScale(s => Math.max(1, Math.min(s + delta, 5)));
    };

    return (
        <div 
            ref={containerRef}
            className="w-full h-full flex items-center justify-center overflow-hidden"
            style={{ touchAction: scale > 1 ? 'none' : 'pan-y' }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onClick={handleTap}
            onWheel={onWheel}
        >
             <img 
                src={src} 
                className="max-w-full max-h-full object-contain select-none pointer-events-none will-change-transform"
                draggable={false}
                style={{
                    transform: `translate(${translate.x}px, ${translate.y}px) scale(${scale})`,
                    transition: isDragging ? 'none' : 'transform 0.2s ease-out',
                }}
            />
        </div>
    );
});


const PhotoGalleryPage: React.FC<PhotoGalleryPageProps> = ({ bot, onBack }) => {
    const images = useMemo(() => {
        const source = (bot.originalGalleryImages && bot.originalGalleryImages.length > 0)
            ? bot.originalGalleryImages
            : (bot.galleryImages || []);
        return source.filter(src => typeof src === 'string' && src.length > 10);
    }, [bot]);

    const [currentIndex, setCurrentIndex] = useState(0);
    const [isUiVisible, setIsUiVisible] = useState(true);
    const [isMounted, setIsMounted] = useState(false);
    const [isExiting, setIsExiting] = useState(false);
    
    // FIX: Explicitly initialize useRef with undefined. Calling useRef with a generic but no value can cause "Expected 1 arguments, but got 0" error.
    const uiTimeoutRef = useRef<number | undefined>(undefined);
    const scrollRef = useRef<HTMLDivElement>(null);
    const itemRefs = useRef<any[]>([]);
    const imageContainerRefs = useRef<(HTMLDivElement | null)[]>([]);

    useEffect(() => { requestAnimationFrame(() => setIsMounted(true)); }, []);
    
    const resetUiTimeout = useCallback(() => {
        setIsUiVisible(true);
        if (uiTimeoutRef.current) clearTimeout(uiTimeoutRef.current);
        uiTimeoutRef.current = window.setTimeout(() => setIsUiVisible(false), 3000);
    }, []);

    useEffect(() => {
        resetUiTimeout();
        return () => { if (uiTimeoutRef.current) clearTimeout(uiTimeoutRef.current); };
    }, [resetUiTimeout]);

    const handleClose = useCallback(() => {
        setIsExiting(true);
        setTimeout(onBack, 300);
    }, [onBack]);
    
    const handleNavigate = useCallback((direction: 'next' | 'prev') => {
        const imageCount = images.length;
        if(imageCount === 0) return;
        const newIndex = direction === 'next'
            ? (currentIndex + 1) % imageCount
            : (currentIndex - 1 + imageCount) % imageCount;
        
        if (scrollRef.current) {
            scrollRef.current.scrollTo({
                left: scrollRef.current.clientWidth * newIndex,
                behavior: 'auto' // Instant scroll
            });
        }
    }, [currentIndex, images.length]);

    const handleZoomIn = () => itemRefs.current[currentIndex]?.zoomIn();
    const handleZoomOut = () => itemRefs.current[currentIndex]?.zoomOut();
    const toggleUi = () => isUiVisible ? setIsUiVisible(false) : resetUiTimeout();
    
    useEffect(() => {
        itemRefs.current.forEach((ref, index) => {
            if (index !== currentIndex && ref) ref.reset();
        });
        resetUiTimeout();
    }, [currentIndex, resetUiTimeout]);
    
    useEffect(() => {
        if(!scrollRef.current) return;
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        const index = parseInt(entry.target.getAttribute('data-index') || '0', 10);
                        if(!isNaN(index)) setCurrentIndex(index);
                    }
                });
            },
            { root: scrollRef.current, threshold: 0.5 }
        );
        imageContainerRefs.current.forEach(el => {
            if (el) observer.observe(el);
        });
        return () => observer.disconnect();
    }, [images.length]);

    const imageCount = images.length;

    return (
        <div className={`fixed inset-0 z-[60] bg-black flex flex-col items-center justify-center transition-opacity duration-300 ${isMounted && !isExiting ? 'opacity-100' : 'opacity-0'}`}>
            <header className={`absolute top-0 inset-x-0 z-[70] p-4 flex items-center justify-between bg-gradient-to-b from-black/60 to-transparent transition-opacity duration-300 ${isUiVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
                <button onClick={handleClose} className="p-3 rounded-full bg-white/10 text-white backdrop-blur-md hover:bg-white/20 transition-all shadow-lg active:scale-95">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" /></svg>
                </button>
                <div className="flex flex-col items-center text-white">
                    <h2 className="font-bold">{bot.name}</h2>
                    {imageCount > 0 && <p className="text-xs opacity-70 font-mono">{currentIndex + 1} / {imageCount}</p>}
                </div>
                <div className="w-12 h-12" />
            </header>

            <main className="w-full h-full flex flex-col overflow-hidden" onPointerMove={resetUiTimeout}>
                {imageCount > 0 ? (
                    <div ref={scrollRef} className="w-full h-full flex overflow-x-auto overflow-y-hidden snap-x snap-mandatory no-scrollbar">
                        {images.map((src, index) => (
                            <div key={index} data-index={index} ref={el => { imageContainerRefs.current[index] = el; }} className="w-full h-full flex-shrink-0 snap-center">
                                <ZoomableView ref={el => { itemRefs.current[index] = el; }} src={src} onSingleTap={toggleUi}/>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-4 animate-fadeIn">
                        <div className="p-8 rounded-full bg-white/5 backdrop-blur-sm border border-white/10 mb-2">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                        </div>
                        <div>
                            <h3 className="text-2xl font-bold text-white uppercase tracking-tight">No Photos Yet</h3>
                            <p className="text-gray-400 mt-2 max-w-xs mx-auto text-sm">Create a Human with high quality media to see them here in full detail.</p>
                        </div>
                    </div>
                )}
            </main>

            {imageCount > 0 && (
                <footer className={`absolute bottom-0 inset-x-0 z-[70] p-6 flex items-center justify-between transition-opacity duration-300 ${isUiVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
                    <button onClick={() => handleNavigate('prev')} className="p-3 rounded-full bg-white/10 text-white backdrop-blur-md hover:bg-white/20 transition-all shadow-lg active:scale-95">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" /></svg>
                    </button>
                    <div className="flex gap-2 p-2 rounded-full bg-white/10 backdrop-blur-md shadow-lg">
                        <button onClick={handleZoomOut} className="p-2 text-white hover:bg-white/20 rounded-full transition-all active:scale-95">
                             <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M20 12H4" /></svg>
                        </button>
                         <button onClick={handleZoomIn} className="p-2 text-white hover:bg-white/20 rounded-full transition-all active:scale-95">
                             <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" /></svg>
                        </button>
                    </div>
                    <button onClick={() => handleNavigate('next')} className="p-3 rounded-full bg-white/10 text-white backdrop-blur-md hover:bg-white/20 transition-all shadow-lg active:scale-95">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" /></svg>
                    </button>
                </footer>
            )}
        </div>
    );
};

export default PhotoGalleryPage;
