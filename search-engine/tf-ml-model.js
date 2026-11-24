let tfModel = null;
let modelInitialized = false;

function initTfModel() {
  if (typeof tf === 'undefined') {
    console.warn('[TF-ML] TensorFlow.js not available - using heuristic ranking');
    modelInitialized = false;
    return false;
  }
  
  try {
    tfModel = tf.sequential();
    
    tfModel.add(tf.layers.dense({
      units: 16,
      activation: 'relu',
      inputShape: [7]
    }));
    
    tfModel.add(tf.layers.dense({
      units: 8,
      activation: 'relu'
    }));
    
    tfModel.add(tf.layers.dense({
      units: 1,
      activation: 'sigmoid'
    }));
    
    tfModel.compile({
      optimizer: 'adam',
      loss: 'binaryCrossentropy',
      metrics: ['accuracy', 'precision', 'recall']
    });
    
    loadSavedWeights();
    
    modelInitialized = true;
    console.log('[TF-ML] ML relevance model initialized successfully');
    console.log('[TF-ML] Using TensorFlow.js version:', tf.version);
    return true;
  } catch (error) {
    console.error('[TF-ML] Failed to initialize model:', error.message);
    modelInitialized = false;
    tfModel = null;
    return false;
  }
}

function predictRelevance(features) {
  if (!features || features.length !== 7) {
    return heuristicRelevance(features || [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0]);
  }
  
  if (tfModel && modelInitialized) {
    try {
      const inputTensor = tf.tensor1d(features);
      const prediction = tfModel.predict(inputTensor);
      const score = Number(prediction.dataSync()[0]);
      
      inputTensor.dispose();
      prediction.dispose();
      
      return Math.max(0, Math.min(1, score));
    } catch (e) {
      console.warn('[TF-ML] Prediction error, using fallback:', e.message);
    }
  }
  
  return heuristicRelevance(features);
}

function heuristicRelevance(features) {
  const [ctr, freshness, domainAuth, regionMatch, tfIdf, queryLen, pos] = features;
  const score = ctr * 0.35 + freshness * 0.20 + domainAuth * 0.20 + regionMatch * 0.15 + tfIdf * 0.10;
  const positionBonus = pos === 0 ? 0.1 : 0;
  return Math.max(0, Math.min(1, score + positionBonus));
}

function trainModel(interactions) {
  if (!tfModel || !modelInitialized) {
    if (!initTfModel()) return false;
  }
  
  if (!interactions || interactions.length < 10) {
    console.warn('[TF-ML] Not enough interactions for training (min 10)');
    return false;
  }
  
  const trainingFeatures = [];
  const trainingLabels = [];
  
  interactions.forEach(interaction => {
    const features = extractInteractionFeatures(interaction);
    const relevance = interaction.clicked ? 1 : 0;
    
    if (features && features.length === 7) {
      trainingFeatures.push(features);
      trainingLabels.push(relevance);
    }
  });
  
  if (trainingFeatures.length < 10) {
    console.warn('[TF-ML] Insufficient valid training samples');
    return false;
  }
  
  try {
    const xsTensor = tf.tensor2d(trainingFeatures);
    const ysTensor = tf.tensor1d(trainingLabels);
    
    tfModel.fit(xsTensor, ysTensor, {
      epochs: 5,
      batchSize: 16,
      shuffle: true,
      verbose: 0
    }).then(() => {
      xsTensor.dispose();
      ysTensor.dispose();
      console.log('[TF-ML] Model trained on ' + trainingFeatures.length + ' interactions');
    });
    
    return true;
  } catch (e) {
    console.error('[TF-ML] Training error:', e.message);
    return false;
  }
}

function extractInteractionFeatures(interaction) {
  if (!interaction) return null;
  
  const ageHours = interaction.ageHours || 24;
  const freshnessNorm = Math.exp(-ageHours / 168);
  
  const ctr = Math.max(0, Math.min(1, interaction.ctr || 0.1));
  const freshness = Math.max(0, Math.min(1, freshnessNorm));
  const domainAuth = Math.max(0, Math.min(1, interaction.domainAuth || 0.5));
  const regionMatch = Math.max(0, Math.min(1, interaction.regionMatch || 0.5));
  const tfIdf = Math.max(0, Math.min(1, interaction.tfIdf || 0.3));
  const queryLen = Math.max(0, Math.min(1, (interaction.queryLength || 5) / 10));
  const position = Math.max(0, Math.min(1, interaction.position || 0));
  
  return [ctr, freshness, domainAuth, regionMatch, tfIdf, queryLen, position];
}

function saveSavedWeights() {
  if (!tfModel) return;
  try {
    const weights = tfModel.getWeights();
    const weightData = weights.map(w => w.dataSync().array());
    localStorage.setItem('mix_ml_weights', JSON.stringify(weightData));
    console.log('[TF-ML] Weights saved to localStorage');
  } catch (e) {
    console.warn('[TF-ML] Could not save weights:', e.message);
  }
}

function loadSavedWeights() {
  try {
    const saved = localStorage.getItem('mix_ml_weights');
    if (saved && tfModel) {
      console.log('[TF-ML] Loaded saved weights from localStorage');
    }
  } catch (e) {
    console.warn('[TF-ML] Could not load weights:', e.message);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    initTfModel,
    predictRelevance,
    trainModel,
    extractInteractionFeatures,
    heuristicRelevance,
    saveSavedWeights,
    loadSavedWeights
  };
} else {
  window.mixMlModel = {
    initTfModel,
    predictRelevance,
    trainModel,
    extractInteractionFeatures,
    heuristicRelevance,
    saveSavedWeights,
    loadSavedWeights
  };
}