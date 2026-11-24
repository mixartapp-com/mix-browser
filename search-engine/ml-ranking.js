// ML Ranking Module for MIX Search
// Combines multiple ranking factors for relevance prediction

const { predictRelevance, heuristicRelevance, initTfModel } = require('./tf-ml-model');

// Initialize TensorFlow.js model on module load
let tfModelInitialized = initTfModel();
if (tfModelInitialized) {
  console.log('[ML] TensorFlow.js ML ranking model initialized');
}

// Combine ML prediction with heuristic ranking
function combineRanking(heuristicScore, features) {
  // If ML model is available, get relevance prediction
  let mlScore = 0.5; // default middle score
  
  if (typeof window !== 'undefined' && window.mixMlModel && tfModelInitialized) {
    try {
      mlScore = predictRelevance(features);
    } catch (e) {
      console.warn('[ML] ML prediction failed, using heuristic:', e.message);
    }
  }
  
  // Combine: 60% ML prediction, 40% heuristic ranking
  const mlWeight = 0.6;
  return (mlScore * mlWeight) + (heuristicScore * (1 - mlWeight));
}

// Extract features for ML model from page data and interaction
function extractFeaturesForML(page, interaction = {}) {
  const ctr = interaction.ctr !== undefined ? interaction.ctr : page.ctrScore || 0;
  const ageHours = page.ageHours || (page.crawled_at ? (Date.now() - page.crawled_at) / (1000 * 60 * 60) : 24);
  const freshness = Math.exp(-ageHours / 168); // Decay over 7 days
  const domainAuth = page.domainAuthority || 0.5;
  const regionMatch = interaction.regionMatch !== undefined ? interaction.regionMatch : page.regionMatch || 0.5;
  const tfIdf = page.tfScore || 0;
  const queryLen = (interaction.queryLength || 5) / 10; // Normalized
  const position = interaction.position !== undefined ? interaction.position : 0;
  
  return [ctr, freshness, domainAuth, regionMatch, tfIdf, queryLen, position];
}

// Calculate final relevance score using combined ranking
function calculateRelevanceScore(page, interaction = {}) {
  // Extract features and get heuristic score
  const features = extractFeaturesForML(page, interaction);
  const heuristicScore = heuristicRelevance(features);
  
  // Combine with ML prediction
  const finalScore = combineRanking(heuristicScore, features);
  
  return {
    score: finalScore,
    heuristicScore: heuristicScore,
    mlScore: typeof window !== 'undefined' && window.mixMlModel ? (typeof predictRelevance !== 'undefined' ? 0.5 : 0) : 0.5,
    features: features
  };
}

// Train ML model from user interaction data
function trainFromInteractions(interactions) {
  if (!interactions || interactions.length === 0) return false;
  
  let validSamples = 0;
  const trainingData = [];
  
  interactions.forEach(interaction => {
    const page = interaction.page;
    if (!page) return;
    
    const features = extractFeaturesForML(page, interaction);
    const clicked = interaction.clicked === true || interaction.clicked === 1;
    
    if (features) {
      trainingData.push({
        features: features,
        label: clicked ? 1 : 0
      });
      validSamples++;
    }
  });
  
  if (validSamples >= 10) {
    try {
      // Retrain the model with new data
      const { trainModel } = require('./tf-ml-model');
      trainModel(trainingData);
      console.log('[ML] Model retrained from ' + validSamples + ' interactions');
      return true;
    } catch (e) {
      console.error('[ML] Training error:', e.message);
    }
  }
  
  return false;
}

// Get model status
function getModelStatus() {
  return {
    tfjsAvailable: typeof tf !== 'undefined',
    modelInitialized: true, // Set based on initTfModel() return
    heuristicFallback: true
  };
}

module.exports = {
  calculateRelevanceScore,
  trainFromInteractions,
  extractFeaturesForML,
  combineRanking,
  getModelStatus,
  heuristicRelevance
};
    config.ML = config.ML || {};
    config.ML.ctrThreshold = totalCtr / count;
    config.ML.freshnessThreshold = totalFresh / count;
    config.ML.domainAuthorityThreshold = totalDomain / count;
    config.ML.clickRate = totalClicks / count;
    config.ML.returnRate = totalReturns / count;
    console.log('[ML] Эвристики обновлены:', count, 'взаимодействий');
  }
}

function predictRelevance(page, interaction = {}) {
  if (!isInitialized) initializeML();
  const f = extractFeatures(page, interaction);
  const wCtr = (config.ML && config.ML.ctrWeight) !== undefined ? config.ML.ctrWeight : 0.25;
  const wFresh = (config.ML && config.ML.freshnessWeight) !== undefined ? config.ML.freshnessWeight : 0.2;
  const wDomain = (config.ML && config.ML.domainWeight) !== undefined ? config.ML.domainWeight : 0.2;
  const wRegion = (config.ML && config.ML.regionWeight) !== undefined ? config.ML.regionWeight : 0.15;
  const wTF = (config.ML && config.ML.tfWeight) !== undefined ? config.ML.tfWeight : 0.1;
  const wRank = (config.ML && config.ML.rankWeight) !== undefined ? config.ML.rankWeight : 0.1;
  const baseScore = (page.tfScore || 0) * 0.3 + (page.rank_score || 0) * 0.3;
  const mlScore = model ? model.predict(features) : 0.5;
  const finalScore = Math.round((
    baseScore * 0.4 + mlScore * 0.3 + f.ctr * wCtr + f.freshness * wFresh +
    f.domainAuthority * wDomain + (f.regionMatch ? 0.1 : 0) + f.tf * wTF + f.pageRank * wRank
  ) * 100) / 100;
  return Math.max(0, Math.min(1, finalScore));
}

function initializeML() {
  if (isInitialized) return;
  isInitialized = true;
  // В node-окружении используем простую эвристическую модель
  // (полноценный TensorFlow.js требует native bindings)
  model = {
    predict: (features) => {
      let score = 0.5;
      if (features.ctr > 0.5) score += 0.2;
      if (features.freshness > 0.5) score += 0.15;
      if (features.domainAuthority > 0.5) score += 0.1;
      if (features.regionMatch) score += 0.1;
      return Math.min(Math.max(score, 0), 1);
    }
  };
  console.log('[ML] Инициализация эвристической модели');
}

module.exports = { initializeML, extractFeatures, trainModel, predictRelevance };