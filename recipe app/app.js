import React, { useState, useRef, useEffect } from 'react';
import { Camera, Upload, Loader2, Info, Save, List, ArrowLeft, Trash2 } from 'lucide-react';

export default function FoodCalorieAnalyzer() {
  const [image, setImage] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [view, setView] = useState('landing'); // 'landing', 'home', 'saved', 'detail'
  const [savedRecipes, setSavedRecipes] = useState([]);
  const [selectedRecipe, setSelectedRecipe] = useState(null);
  const [showSuccessPopup, setShowSuccessPopup] = useState(false);
  const [showDeletePopup, setShowDeletePopup] = useState(false);
  const [recipeToDelete, setRecipeToDelete] = useState(null);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  // Sound effects using Web Audio API
  const playSound = (type) => {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    switch(type) {
      case 'success': // Save recipe sound
        oscillator.frequency.setValueAtTime(523.25, audioContext.currentTime); // C5
        oscillator.frequency.setValueAtTime(659.25, audioContext.currentTime + 0.1); // E5
        oscillator.frequency.setValueAtTime(783.99, audioContext.currentTime + 0.2); // G5
        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.4);
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.4);
        break;
        
      case 'delete': // Delete sound
        oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(200, audioContext.currentTime + 0.3);
        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.3);
        break;
        
      case 'click': // Button click sound
        oscillator.frequency.setValueAtTime(600, audioContext.currentTime);
        gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.1);
        break;
        
      case 'upload': // Upload/analyze sound
        oscillator.frequency.setValueAtTime(400, audioContext.currentTime);
        oscillator.frequency.setValueAtTime(600, audioContext.currentTime + 0.05);
        gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.15);
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.15);
        break;
        
      case 'cancel': // Cancel sound
        oscillator.frequency.setValueAtTime(300, audioContext.currentTime);
        gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.1);
        break;
    }
  };

  useEffect(() => {
    loadRecipes();
  }, []);

  const loadRecipes = () => {
    const recipes = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith('recipe_')) {
        const recipe = JSON.parse(localStorage.getItem(key));
        recipes.push(recipe);
      }
    }
    recipes.sort((a, b) => new Date(b.savedDate) - new Date(a.savedDate));
    setSavedRecipes(recipes);
  };

  const saveRecipe = () => {
    if (!result) return;
    
    playSound('success');
    
    const recipeId = `recipe_${Date.now()}`;
    const recipeData = {
      id: recipeId,
      ...result,
      image: image,
      savedDate: new Date().toISOString()
    };
    
    localStorage.setItem(recipeId, JSON.stringify(recipeData));
    loadRecipes();
    
    setShowSuccessPopup(true);
    setTimeout(() => {
      setShowSuccessPopup(false);
    }, 2000);
  };

  const deleteRecipe = (recipeId, e) => {
    e.stopPropagation();
    setRecipeToDelete(recipeId);
    setShowDeletePopup(true);
  };

  const confirmDelete = () => {
    playSound('delete');
    if (recipeToDelete) {
      localStorage.removeItem(recipeToDelete);
      loadRecipes();
      if (selectedRecipe?.id === recipeToDelete) {
        setView('saved');
        setSelectedRecipe(null);
      }
    }
    setShowDeletePopup(false);
    setRecipeToDelete(null);
  };

  const cancelDelete = () => {
    setShowDeletePopup(false);
    setRecipeToDelete(null);
  };

  const viewRecipeDetail = (recipe) => {
    setSelectedRecipe(recipe);
    setView('detail');
  };

  const analyzeImage = async (imageData) => {
    setAnalyzing(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "image",
                  source: {
                    type: "base64",
                    media_type: imageData.split(';')[0].split(':')[1],
                    data: imageData.split(',')[1]
                  }
                },
                {
                  type: "text",
                  text: `Analyze this food image and provide detailed nutritional information. First, identify the dish name/meal name, then list individual ingredients. Return ONLY a JSON object (no markdown, no backticks) with this exact structure:
{
  "dishName": "name of the dish/meal",
  "foodItems": ["item1", "item2"],
  "totalCalories": number,
  "protein": number,
  "carbs": number,
  "fat": number,
  "fiber": number,
  "servingSize": "description",
  "confidence": "high/medium/low"
}`
                }
              ]
            }
          ]
        })
      });

      const data = await response.json();
      const text = data.content.find(item => item.type === "text")?.text || "";
      const cleanText = text.replace(/```json|```/g, '').trim();
      const nutrition = JSON.parse(cleanText);
      
      setResult(nutrition);
    } catch (err) {
      setError("Failed to analyze image. Please try again.");
      console.error(err);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const imageData = event.target.result;
        setImage(imageData);
        // Don't analyze immediately - let user confirm first
      };
      reader.readAsDataURL(file);
    }
  };

  const confirmAndAnalyze = () => {
    if (image) {
      playSound('upload');
      analyzeImage(image);
    }
  };

  const changeImage = () => {
    setImage(null);
    setResult(null);
    setError(null);
    // Reset file inputs
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const startNewAnalysis = () => {
    setImage(null);
    setResult(null);
    setError(null);
    setView('home');
  };

  const NutritionDetails = ({ data, showSaveButton = false }) => (
    <div className="bg-white rounded-2xl shadow-lg p-6 animate-fadeIn">
      <h2 className="text-2xl font-bold text-gray-800 mb-4">
        Nutritional Information
      </h2>

      {data.dishName && (
        <div className="mb-6 text-center">
          <h3 className="text-3xl font-bold text-gray-800 mb-2">
            {data.dishName}
          </h3>
          <div className="w-20 h-1 bg-gradient-to-r from-green-400 to-blue-500 mx-auto rounded-full"></div>
        </div>
      )}

      <div className="mb-6">
        <h3 className="text-sm font-semibold text-gray-500 uppercase mb-2">
          Ingredients Detected
        </h3>
        <div className="flex flex-wrap gap-2">
          {data.foodItems.map((item, index) => (
            <span
              key={index}
              className="bg-green-100 text-green-800 px-4 py-2 rounded-full text-sm font-medium"
            >
              {item}
            </span>
          ))}
        </div>
      </div>

      <div className="bg-gradient-to-br from-orange-400 to-red-500 rounded-xl p-6 text-white mb-6 shadow-md">
        <div className="text-center">
          <p className="text-sm font-medium opacity-90 mb-1">Total Calories</p>
          <p className="text-5xl font-bold">{data.totalCalories}</p>
          <p className="text-sm opacity-90 mt-1">kcal</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="bg-blue-50 rounded-xl p-4">
          <p className="text-sm text-gray-600 mb-1">Protein</p>
          <p className="text-2xl font-bold text-blue-700">{data.protein}g</p>
        </div>
        <div className="bg-yellow-50 rounded-xl p-4">
          <p className="text-sm text-gray-600 mb-1">Carbs</p>
          <p className="text-2xl font-bold text-yellow-700">{data.carbs}g</p>
        </div>
        <div className="bg-pink-50 rounded-xl p-4">
          <p className="text-sm text-gray-600 mb-1">Fat</p>
          <p className="text-2xl font-bold text-pink-700">{data.fat}g</p>
        </div>
        <div className="bg-green-50 rounded-xl p-4">
          <p className="text-sm text-gray-600 mb-1">Fiber</p>
          <p className="text-2xl font-bold text-green-700">{data.fiber}g</p>
        </div>
      </div>

      <div className="bg-gray-50 rounded-xl p-4 mb-6">
        <div className="flex items-start gap-2">
          <Info size={20} className="text-gray-500 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-sm text-gray-600 mb-1">
              <span className="font-semibold">Serving Size:</span> {data.servingSize}
            </p>
            <p className="text-sm text-gray-600">
              <span className="font-semibold">Confidence:</span>{' '}
              <span className={`capitalize ${
                data.confidence === 'high' ? 'text-green-600' :
                data.confidence === 'medium' ? 'text-yellow-600' :
                'text-orange-600'
              }`}>
                {data.confidence}
              </span>
            </p>
            {data.savedDate && (
              <p className="text-sm text-gray-600 mt-1">
                <span className="font-semibold">Saved:</span> {new Date(data.savedDate).toLocaleString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                  hour12: true
                })}
              </p>
            )}
          </div>
        </div>
      </div>

      {showSaveButton ? (
        <div className="flex gap-3">
          <button
            onClick={saveRecipe}
            className="flex-1 bg-green-600 text-white py-3 px-6 rounded-xl font-semibold hover:bg-green-700 transition-all flex items-center justify-center gap-2"
          >
            <Save size={20} />
            Save Recipe
          </button>
          <button
            onClick={startNewAnalysis}
            className="flex-1 bg-gray-800 text-white py-3 px-6 rounded-xl font-semibold hover:bg-gray-900 transition-all"
          >
            Analyze Another
          </button>
        </div>
      ) : (
        <button
          onClick={startNewAnalysis}
          className="w-full bg-gray-800 text-white py-3 px-6 rounded-xl font-semibold hover:bg-gray-900 transition-all"
        >
          Analyze New Food
        </button>
      )}
    </div>
  );

  // Landing Page
  if (view === 'landing') {
    return (
      <>
        <style>{`
          @keyframes float {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-20px); }
          }
          .animate-float {
            animation: float 3s ease-in-out infinite;
          }
          @keyframes fadeInUp {
            from {
              opacity: 0;
              transform: translateY(30px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
          .animate-fade-in-up {
            animation: fadeInUp 0.8s ease-out forwards;
          }
        `}</style>
        <div className="min-h-screen bg-gradient-to-br from-green-400 via-emerald-500 to-teal-600 relative overflow-hidden">
          {/* Animated Background Elements */}
          <div className="absolute inset-0 overflow-hidden">
            <div className="absolute top-20 left-10 w-72 h-72 bg-white opacity-10 rounded-full blur-3xl animate-float"></div>
            <div className="absolute bottom-20 right-10 w-96 h-96 bg-yellow-300 opacity-10 rounded-full blur-3xl animate-float" style={{animationDelay: '1s'}}></div>
            <div className="absolute top-1/2 left-1/2 w-80 h-80 bg-blue-300 opacity-10 rounded-full blur-3xl animate-float" style={{animationDelay: '2s'}}></div>
          </div>

          <div className="relative z-10 flex flex-col items-center justify-center min-h-screen px-4 py-12">
            {/* Logo/Icon */}
            <div className="mb-8 animate-fade-in-up">
              <div className="w-32 h-32 bg-white rounded-3xl shadow-2xl flex items-center justify-center transform hover:scale-110 transition-transform">
                <span className="text-7xl">🍎</span>
              </div>
            </div>

            {/* Main Heading */}
            <h1 className="text-5xl md:text-7xl font-bold text-white text-center mb-4 animate-fade-in-up" style={{animationDelay: '0.2s'}}>
              AI Food Analyzer
            </h1>
            
            <p className="text-xl md:text-2xl text-white text-center mb-8 max-w-2xl animate-fade-in-up opacity-90" style={{animationDelay: '0.4s'}}>
              Snap. Analyze. Track. Get instant nutritional insights powered by AI
            </p>

            {/* CTA Button */}
            <button
              onClick={() => setView('home')}
              className="bg-white text-green-600 px-12 py-5 rounded-2xl text-xl font-bold shadow-2xl hover:shadow-3xl transform hover:scale-105 transition-all animate-fade-in-up mb-16"
              style={{animationDelay: '0.6s'}}
            >
              Get Started →
            </button>

            {/* Features Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl w-full animate-fade-in-up" style={{animationDelay: '0.8s'}}>
              <div className="bg-white bg-opacity-20 backdrop-blur-lg rounded-2xl p-6 text-center hover:bg-opacity-30 transition-all">
                <div className="text-5xl mb-4">📸</div>
                <h3 className="text-xl font-bold text-white mb-2">Instant Capture</h3>
                <p className="text-white opacity-90">Take a photo or upload any food image</p>
              </div>
              
              <div className="bg-white bg-opacity-20 backdrop-blur-lg rounded-2xl p-6 text-center hover:bg-opacity-30 transition-all">
                <div className="text-5xl mb-4">🤖</div>
                <h3 className="text-xl font-bold text-white mb-2">AI-Powered</h3>
                <p className="text-white opacity-90">Advanced AI identifies food & calculates nutrition</p>
              </div>
              
              <div className="bg-white bg-opacity-20 backdrop-blur-lg rounded-2xl p-6 text-center hover:bg-opacity-30 transition-all">
                <div className="text-5xl mb-4">📊</div>
                <h3 className="text-xl font-bold text-white mb-2">Track & Save</h3>
                <p className="text-white opacity-90">Save your meals and build your nutrition history</p>
              </div>
            </div>

            {/* Stats */}
            <div className="flex flex-wrap justify-center gap-8 mt-12 animate-fade-in-up" style={{animationDelay: '1s'}}>
              <div className="text-center">
                <div className="text-4xl font-bold text-white">Accurate</div>
                <div className="text-white opacity-80">AI Analysis</div>
              </div>
              <div className="text-center">
                <div className="text-4xl font-bold text-white">Instant</div>
                <div className="text-white opacity-80">Results</div>
              </div>
              <div className="text-center">
                <div className="text-4xl font-bold text-white">Free</div>
                <div className="text-white opacity-80">To Use</div>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (view === 'home') {
    return (
      <>
        <style>{`
          @keyframes bounceIn {
            0% {
              transform: scale(0.3);
              opacity: 0;
            }
            50% {
              transform: scale(1.05);
            }
            70% {
              transform: scale(0.9);
            }
            100% {
              transform: scale(1);
              opacity: 1;
            }
          }
          .animate-bounce-in {
            animation: bounceIn 0.5s cubic-bezier(0.68, -0.55, 0.265, 1.55);
          }
        `}</style>
        <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 p-4">
          <div className="max-w-2xl mx-auto">
            {/* Success Popup */}
            {showSuccessPopup && (
              <div className="fixed inset-0 flex items-center justify-center z-50 p-4">
                <div className="absolute inset-0 bg-black bg-opacity-30 backdrop-blur-sm"></div>
                <div className="bg-gradient-to-br from-white to-green-50 rounded-3xl shadow-2xl p-8 relative z-10 max-w-sm w-full animate-bounce-in border-4 border-green-200">
                  <div className="text-center">
                    <div className="mb-4 inline-flex items-center justify-center w-24 h-24 bg-gradient-to-br from-green-400 via-emerald-500 to-teal-500 rounded-full shadow-lg">
                      <svg className="w-14 h-14 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"></path>
                      </svg>
                    </div>
                    <h3 className="text-3xl font-bold bg-gradient-to-r from-green-600 to-emerald-600 bg-clip-text text-transparent mb-2">
                      Recipe Saved!
                    </h3>
                    <p className="text-gray-600 text-lg">
                      ✨ Successfully added to your collection
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Delete Confirmation Popup */}
            {showDeletePopup && (
              <div className="fixed inset-0 flex items-center justify-center z-50 p-4">
                <div className="absolute inset-0 bg-black bg-opacity-30 backdrop-blur-sm" onClick={cancelDelete}></div>
                <div className="bg-white rounded-3xl shadow-2xl p-8 relative z-10 max-w-sm w-full animate-bounce-in border-4 border-red-200">
                  <div className="text-center">
                    <div className="mb-4 inline-flex items-center justify-center w-24 h-24 bg-gradient-to-br from-red-400 via-red-500 to-pink-500 rounded-full shadow-lg">
                      <svg className="w-14 h-14 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path>
                      </svg>
                    </div>
                    <h3 className="text-2xl font-bold text-gray-800 mb-2">
                      Delete Recipe?
                    </h3>
                    <p className="text-gray-600 mb-6">
                      Are you sure you want to delete this recipe? This action cannot be undone.
                    </p>
                    <div className="flex gap-3">
                      <button
                        onClick={cancelDelete}
                        className="flex-1 bg-gray-200 text-gray-800 py-3 px-6 rounded-xl font-semibold hover:bg-gray-300 transition-all"
                      >
                        No, Keep It
                      </button>
                      <button
                        onClick={confirmDelete}
                        className="flex-1 bg-gradient-to-r from-red-500 to-pink-600 text-white py-3 px-6 rounded-xl font-semibold hover:from-red-600 hover:to-pink-700 transition-all"
                      >
                        Yes, Delete
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="text-center mb-8 pt-6">
              <h1 className="text-3xl md:text-4xl font-bold text-gray-800 mb-2">
                🍎 AI Food Analyzer
              </h1>
              <p className="text-gray-600">
                Snap a photo to get instant nutritional information
              </p>
            </div>

            <div className="flex justify-end mb-4">
              <button
                onClick={() => setView('saved')}
                className="bg-white text-gray-800 py-2 px-4 rounded-xl font-semibold hover:bg-gray-100 transition-all flex items-center gap-2 shadow-md"
              >
                <List size={20} />
                Saved Recipes ({savedRecipes.length})
              </button>
            </div>

            <div className="bg-white rounded-2xl shadow-lg p-6 mb-6">
              {!image && (
                <div className="flex flex-col sm:flex-row gap-4 mb-6">
                  <button
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex-1 bg-gradient-to-r from-green-500 to-emerald-600 text-white py-4 px-6 rounded-xl font-semibold flex items-center justify-center gap-2 hover:from-green-600 hover:to-emerald-700 transition-all shadow-md"
                  >
                    <Camera size={24} />
                    Take Photo
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 bg-gradient-to-r from-blue-500 to-indigo-600 text-white py-4 px-6 rounded-xl font-semibold flex items-center justify-center gap-2 hover:from-blue-600 hover:to-indigo-700 transition-all shadow-md"
                  >
                    <Upload size={24} />
                    Upload Image
                  </button>
                </div>
              )}

              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImageUpload}
                className="hidden"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />

              {/* Image Preview */}
              {image && !analyzing && !result && (
                <div className="mt-4">
                  <img
                    src={image}
                    alt="Food"
                    className="w-full rounded-xl shadow-md max-h-96 object-cover mb-4"
                  />
                  <div className="flex gap-3">
                    <button
                      onClick={confirmAndAnalyze}
                      className="flex-1 bg-gradient-to-r from-green-500 to-emerald-600 text-white py-4 px-6 rounded-xl font-semibold hover:from-green-600 hover:to-emerald-700 transition-all shadow-md flex items-center justify-center gap-2"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                      </svg>
                      Analyze This Image
                    </button>
                    <button
                      onClick={changeImage}
                      className="flex-1 bg-gradient-to-r from-red-500 to-pink-600 text-white py-4 px-6 rounded-xl font-semibold hover:from-red-600 hover:to-pink-700 transition-all shadow-md flex items-center justify-center gap-2"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path>
                      </svg>
                      Change Image
                    </button>
                  </div>
                </div>
              )}

              {/* Loading State */}
              {analyzing && image && (
                <div className="mt-4 relative">
                  <img
                    src={image}
                    alt="Food"
                    className="w-full rounded-xl shadow-md max-h-96 object-cover blur-sm"
                  />
                  <div className="absolute inset-0 bg-black bg-opacity-40 rounded-xl flex flex-col items-center justify-center">
                    <div className="bg-white rounded-2xl p-8 shadow-2xl">
                      <Loader2 className="animate-spin text-green-600 mb-4 mx-auto" size={56} />
                      <p className="text-gray-800 font-bold text-xl mb-2">Analyzing your food...</p>
                      <p className="text-gray-600 text-sm">This may take a few seconds</p>
                      <div className="mt-4 w-64 h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-green-400 to-emerald-500 rounded-full animate-loading-bar"></div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {error && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 mt-4">
                  <p className="text-red-700 text-center">{error}</p>
                </div>
              )}
            </div>

            {result && !analyzing && (
              <NutritionDetails data={result} showSaveButton={true} />
            )}

            {!image && (
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mt-6">
                <p className="text-sm text-blue-800 text-center">
                  💡 <span className="font-semibold">Tip:</span> For best results, take clear photos with good lighting and include the entire meal in frame.
                </p>
              </div>
            )}
          </div>
        </div>
      </>
    );
  }

  if (view === 'saved') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 p-4">
        <div className="max-w-2xl mx-auto">
          {/* Delete Confirmation Popup */}
          {showDeletePopup && (
            <div className="fixed inset-0 flex items-center justify-center z-50 p-4">
              <div className="absolute inset-0 bg-black bg-opacity-30 backdrop-blur-sm" onClick={cancelDelete}></div>
              <div className="bg-white rounded-3xl shadow-2xl p-8 relative z-10 max-w-sm w-full animate-bounce-in border-4 border-red-200">
                <div className="text-center">
                  <div className="mb-4 inline-flex items-center justify-center w-24 h-24 bg-gradient-to-br from-red-400 via-red-500 to-pink-500 rounded-full shadow-lg">
                    <svg className="w-14 h-14 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path>
                    </svg>
                  </div>
                  <h3 className="text-2xl font-bold text-gray-800 mb-2">
                    Delete Recipe?
                  </h3>
                  <p className="text-gray-600 mb-6">
                    Are you sure you want to delete this recipe? This action cannot be undone.
                  </p>
                  <div className="flex gap-3">
                    <button
                      onClick={cancelDelete}
                      className="flex-1 bg-gray-200 text-gray-800 py-3 px-6 rounded-xl font-semibold hover:bg-gray-300 transition-all"
                    >
                      No, Keep It
                    </button>
                    <button
                      onClick={confirmDelete}
                      className="flex-1 bg-gradient-to-r from-red-500 to-pink-600 text-white py-3 px-6 rounded-xl font-semibold hover:from-red-600 hover:to-pink-700 transition-all"
                    >
                      Yes, Delete
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
          
          <div className="pt-6 mb-6">
            <button
              onClick={() => setView('home')}
              className="mb-4 text-gray-600 hover:text-gray-800 flex items-center gap-2"
            >
              <ArrowLeft size={20} />
              Back to Analyzer
            </button>
            <h1 className="text-3xl md:text-4xl font-bold text-gray-800 mb-2">
              📚 Saved Recipes
            </h1>
            <p className="text-gray-600">
              {savedRecipes.length} recipe{savedRecipes.length !== 1 ? 's' : ''} saved
            </p>
          </div>

          {savedRecipes.length === 0 ? (
            <div className="bg-white rounded-2xl shadow-lg p-12 text-center">
              <p className="text-gray-500 text-lg mb-4">No saved recipes yet</p>
              <button
                onClick={() => setView('home')}
                className="bg-green-600 text-white py-3 px-6 rounded-xl font-semibold hover:bg-green-700 transition-all"
              >
                Analyze Your First Food
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {savedRecipes.map((recipe) => (
                <div
                  key={recipe.id}
                  onClick={() => viewRecipeDetail(recipe)}
                  className="bg-gradient-to-br from-white to-green-50 rounded-2xl shadow-lg p-5 hover:shadow-2xl transition-all cursor-pointer border-2 border-green-100 hover:border-green-300 transform hover:-translate-y-1"
                >
                  <div className="flex gap-4">
                    {recipe.image && (
                      <div className="relative flex-shrink-0">
                        <img
                          src={recipe.image}
                          alt={recipe.dishName}
                          className="w-28 h-28 object-cover rounded-xl shadow-md ring-2 ring-green-200"
                        />
                        <div className="absolute -top-2 -right-2 bg-gradient-to-br from-orange-400 to-red-500 text-white text-xs font-bold px-2 py-1 rounded-full shadow-md">
                          {recipe.totalCalories} kcal
                        </div>
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h3 className="text-xl font-bold text-gray-800 mb-1 truncate">
                        {recipe.dishName}
                      </h3>
                      <div className="flex items-center gap-2 text-xs text-gray-500 mb-3">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
                        </svg>
                        <span>
                          {new Date(recipe.savedDate).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                            hour12: true
                          })}
                        </span>
                      </div>
                      <div className="flex gap-2 flex-wrap">
                        <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1">
                          <span className="text-lg">💪</span> P: {recipe.protein}g
                        </span>
                        <span className="bg-yellow-100 text-yellow-700 px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1">
                          <span className="text-lg">🌾</span> C: {recipe.carbs}g
                        </span>
                        <span className="bg-pink-100 text-pink-700 px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1">
                          <span className="text-lg">🥑</span> F: {recipe.fat}g
                        </span>
                        <span className="bg-green-100 text-green-700 px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1">
                          <span className="text-lg">🌱</span> Fb: {recipe.fiber}g
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={(e) => deleteRecipe(recipe.id, e)}
                      className="text-red-500 hover:text-red-700 hover:bg-red-50 p-3 rounded-xl self-start transition-all"
                    >
                      <Trash2 size={20} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (view === 'detail' && selectedRecipe) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 p-4">
        <div className="max-w-2xl mx-auto">
          <div className="pt-6 mb-6">
            <button
              onClick={() => setView('saved')}
              className="text-gray-600 hover:text-gray-800 flex items-center gap-2"
            >
              <ArrowLeft size={20} />
              Back to Saved Recipes
            </button>
          </div>

          {selectedRecipe.image && (
            <div className="mb-6">
              <img
                src={selectedRecipe.image}
                alt={selectedRecipe.dishName}
                className="w-full rounded-2xl shadow-lg max-h-96 object-cover"
              />
            </div>
          )}

          <NutritionDetails data={selectedRecipe} showSaveButton={false} />
        </div>
      </div>
    );
  }
}