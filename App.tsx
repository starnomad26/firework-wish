
import React, { useState } from 'react';
import FireworkCanvas from './components/FireworkCanvas.tsx';

const App: React.FC = () => {
  const [wish, setWish] = useState('');
  const [triggerLaunch, setTriggerLaunch] = useState<{ wish: string; id: number } | null>(null);

  const handleLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wish.trim()) return;
    
    setTriggerLaunch({ wish: wish.trim(), id: Date.now() });
    setWish('');
  };

  return (
    <div className="relative w-full h-screen bg-[#0a0a0a] overflow-hidden flex items-center justify-center font-times">
      {/* Vertical Container (Tetris-like Aspect Ratio) */}
      <div className="relative h-[90vh] aspect-[9/16] bg-black border-x border-white/10 shadow-2xl shadow-white/5 overflow-hidden">
        {/* Canvas Layer */}
        <FireworkCanvas launchRequest={triggerLaunch} />

        {/* Branding Overlay */}
        <div className="absolute bottom-6 left-0 right-0 text-center pointer-events-none z-20">
          <h1 className="text-white/20 text-[10px] uppercase tracking-[0.5em]">Ephemeral Column</h1>
        </div>

        {/* Input UI Overlay */}
        <div className="z-30 absolute top-12 left-0 right-0 px-6 pointer-events-none">
          <form 
            onSubmit={handleLaunch} 
            className="flex flex-col gap-3 pointer-events-auto"
          >
            <div className="relative">
              <input
                type="text"
                value={wish}
                onChange={(e) => setWish(e.target.value)}
                placeholder="Write your wish..."
                className="w-full bg-transparent border-b border-white/20 text-white px-1 py-2 focus:outline-none focus:border-white transition-colors text-sm italic placeholder:text-white/10 text-center"
                maxLength={60}
              />
            </div>
            <button
              type="submit"
              disabled={!wish.trim()}
              className="mx-auto text-white/40 border border-white/20 px-4 py-1.5 rounded-sm hover:border-white/60 hover:text-white transition-all disabled:opacity-10 disabled:cursor-not-allowed text-[10px] uppercase tracking-widest"
            >
              Launch Wish
            </button>
          </form>
        </div>
      </div>
      
      {/* Background decoration */}
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_center,_#111_0%,_#000_100%)]"></div>
    </div>
  );
};

export default App;
