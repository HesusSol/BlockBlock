// Wallet management and API configuration
let solanaWallet = null;

// Backend API configuration
const API_BASE_URL = 'http://localhost:3001/api';

// Token configuration (will be fetched from backend)
let tokenInfo = {
    mint: 'B29VFNAL4vh7rNcZMCmsHkZaYzUaVj3UinU3dFh6pump',
    symbol: 'TOKEN',
    decimals: 9,
    name: 'Betting Token'
};

// API helper functions
async function apiCall(endpoint, options = {}) {
    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            },
            ...options
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'API request failed');
        }
        
        return data;
    } catch (error) {
        console.error('API call failed:', error);
        throw error;
    }
}

// Initialize backend connection and fetch token info
async function initializeBackendConnection() {
    try {
        // Test backend connection
        const healthResponse = await fetch('http://localhost:3001/health');
        if (!healthResponse.ok) {
            throw new Error('Backend not available');
        }
        
        // Fetch token information from backend
        const tokenResponse = await apiCall('/wallet/token/info');
        if (tokenResponse.success) {
            tokenInfo = tokenResponse.data;
            console.log('Token info loaded:', tokenInfo);
        }
        
        console.log('Backend connection established');
        return true;
    } catch (error) {
        console.error('Failed to connect to backend:', error);
        alert('Backend server is not available. Please make sure the backend is running on port 3001.');
        return false;
    }
}

// Check if Solflare is available
function isSolflareAvailable() {
    const available = typeof window.solflare !== 'undefined' && window.solflare.connect;
    console.log('Solflare available:', available);
    if (available) {
        console.log('Solflare object:', window.solflare);
    }
    return available;
}

// Connect to Solflare wallet
async function connectWallet() {
    try {
        if (!isSolflareAvailable()) {
            alert('Solflare wallet not detected. Please install Solflare extension from Chrome Web Store or visit solflare.com');
            return false;
        }

        // Check backend connection first
        const backendOk = await initializeBackendConnection();
        if (!backendOk) {
            return false;
        }

        // Show connecting status
        const connectBtn = document.getElementById('connectWalletBtn');
        const originalText = connectBtn.textContent;
        connectBtn.textContent = 'Connecting...';
        connectBtn.disabled = true;

        const response = await window.solflare.connect();
        console.log('Solflare connect response:', response);
        console.log('Solflare publicKey after connect:', window.solflare.publicKey);
        
        // Check if connection was successful
        if (response === true && window.solflare.publicKey) {
            solanaWallet = {
                publicKey: window.solflare.publicKey.toString(),
                connected: true,
                balance: 0,
                tokenBalance: 0
            };
            
            // Save wallet info to localStorage
            saveWalletToStorage(solanaWallet);
            
            // Get real balances from backend
            await updateWalletBalance();
            
            // Start periodic balance updates
            startBalanceUpdates();
            
            // Update UI
            updateWalletDisplay();
            
            console.log('Wallet connected to mainnet:', solanaWallet.publicKey);
            return true;
        } else {
            throw new Error('Failed to get public key from wallet - response: ' + response);
        }
    } catch (error) {
        console.error('Failed to connect wallet:', error);
        
        // Reset button state
        const connectBtn = document.getElementById('connectWalletBtn');
        connectBtn.textContent = 'Connect Solflare Wallet';
        connectBtn.disabled = false;
        
        // Show user-friendly error message
        if (error.message && error.message.includes('User rejected')) {
            alert('Wallet connection was cancelled.');
        } else if (error.message && error.message.includes('Failed to get public key')) {
            alert('Failed to get wallet address. Please make sure you have approved the connection in Solflare.');
        } else {
            alert('Failed to connect wallet. Please make sure Solflare is installed and the backend is running.\n\nError: ' + error.message);
        }
        return false;
    }
}

// Disconnect wallet
async function disconnectWallet() {
    try {
        if (isSolflareAvailable() && window.solflare.disconnect) {
            await window.solflare.disconnect();
        }
        
        // Stop balance updates
        stopBalanceUpdates();
        
        solanaWallet = null;
        localStorage.removeItem('connectedWallet');
        updateWalletDisplay();
        
        console.log('Wallet disconnected');
    } catch (error) {
        console.error('Error disconnecting wallet:', error);
    }
}

// Get wallet balance from backend API
async function updateWalletBalance() {
    if (!solanaWallet || !solanaWallet.connected) return;
    
    try {
        // Get balance from backend API
        const response = await apiCall(`/wallet/${solanaWallet.publicKey}/balance`);
        
        if (response.success) {
            solanaWallet.balance = response.data.solBalance;
            solanaWallet.tokenBalance = response.data.tokenBalance;
            
            saveWalletToStorage(solanaWallet);
            updateWalletDisplay();
            
            console.log('Updated wallet balance:', response.data.solBalance, 'SOL,', response.data.tokenBalance, tokenInfo.symbol);
        }
    } catch (error) {
        console.error('Failed to get wallet balance:', error);
        // Fallback to showing 0 balance if there's an error
        solanaWallet.balance = 0;
        solanaWallet.tokenBalance = 0;
        updateWalletDisplay();
    }
}

// Save wallet to localStorage
function saveWalletToStorage(wallet) {
    localStorage.setItem('connectedWallet', JSON.stringify(wallet));
}

// Load wallet from localStorage
function loadWalletFromStorage() {
    const stored = localStorage.getItem('connectedWallet');
    if (stored) {
        try {
            solanaWallet = JSON.parse(stored);
            return solanaWallet;
        } catch (error) {
            console.error('Failed to parse stored wallet:', error);
            localStorage.removeItem('connectedWallet');
        }
    }
    return null;
}

// Update wallet display
function updateWalletDisplay() {
    const connectBtn = document.getElementById('connectWalletBtn');
    const walletStatus = document.getElementById('walletStatus');
    const walletInfo = document.getElementById('walletInfo');
    const userAddress = document.getElementById('userAddress');
    const userBalance = document.getElementById('userBalance');
    const modalUserBalance = document.getElementById('modalUserBalance');
    
    if (solanaWallet && solanaWallet.connected) {
        // Show connected state
        walletStatus.style.display = 'none';
        walletInfo.style.display = 'block';
        
        // Display address (shortened)
        const shortAddress = solanaWallet.publicKey.slice(0, 4) + '...' + solanaWallet.publicKey.slice(-4);
        userAddress.textContent = shortAddress;
        
        // Display token balance instead of SOL
        const tokenBalanceText = solanaWallet.tokenBalance ? solanaWallet.tokenBalance.toFixed(3) : '0.000';
        userBalance.textContent = `${tokenBalanceText} ${tokenInfo.symbol}`;
        if (modalUserBalance) modalUserBalance.textContent = `${tokenBalanceText} ${tokenInfo.symbol}`;
        
    } else {
        // Show disconnected state
        walletStatus.style.display = 'block';
        walletInfo.style.display = 'none';
    }
}

// Periodic balance update (every 30 seconds when wallet is connected)
let balanceUpdateInterval = null;

function startBalanceUpdates() {
    if (balanceUpdateInterval) {
        clearInterval(balanceUpdateInterval);
    }
    
    // Update balance every 30 seconds
    balanceUpdateInterval = setInterval(() => {
        if (solanaWallet && solanaWallet.connected) {
            updateWalletBalance();
        } else {
            clearInterval(balanceUpdateInterval);
            balanceUpdateInterval = null;
        }
    }, 30000);
}

function stopBalanceUpdates() {
    if (balanceUpdateInterval) {
        clearInterval(balanceUpdateInterval);
        balanceUpdateInterval = null;
    }
}

// Betting management functions
function loadBets() {
    return JSON.parse(localStorage.getItem('bets') || '[]');
}

function saveBets(bets) {
    localStorage.setItem('bets', JSON.stringify(bets));
}

function getBetsForHood(hoodName) {
    const bets = loadBets();
    return bets.filter(bet => bet.hoodName === hoodName && bet.isActive);
}

function getTotalBetsForHood(hoodName) {
    const bets = getBetsForHood(hoodName);
    return bets.reduce((total, bet) => total + bet.amount, 0);
}

async function placeBet(hoodName, groupName, amount) {
    if (!solanaWallet || !solanaWallet.connected) {
        alert('Please connect your wallet first!');
        return false;
    }
    
    // Check token balance instead of SOL balance
    if (!solanaWallet.tokenBalance || solanaWallet.tokenBalance < amount) {
        if (solanaWallet.tokenBalance === 0) {
            alert(`You don't have any ${tokenInfo.symbol} tokens! Please get some ${tokenInfo.symbol} tokens first to place bets.`);
        } else {
            alert(`Insufficient ${tokenInfo.symbol} balance! You need ${amount} ${tokenInfo.symbol} to place this bet. You have ${solanaWallet.tokenBalance.toFixed(3)} ${tokenInfo.symbol}.`);
        }
        return false;
    }
    
    try {
        // Step 1: Create transaction on backend
        const transactionData = await apiCall('/wallet/bet/create', {
            method: 'POST',
            body: JSON.stringify({
                fromWallet: solanaWallet.publicKey,
                hoodName: hoodName,
                groupName: groupName,
                amount: amount
            })
        });

        if (!transactionData.success) {
            throw new Error(transactionData.error || 'Failed to create bet transaction');
        }

        console.log('Creating bet transaction:', {
            from: solanaWallet.publicKey,
            to: transactionData.data.appWallet,
            amount: amount,
            tokenAmount: transactionData.data.tokenAmount,
            hood: hoodName,
            group: groupName,
            accountsCreated: transactionData.data.accountsCreated
        });

        // Step 2: Recreate transaction from serialized data
        const transactionBytes = new Uint8Array(transactionData.data.transaction);
        const transaction = solanaWeb3.Transaction.from(transactionBytes);
        
        // Step 3: Sign transaction through Solflare
        const signedTransaction = await window.solflare.signTransaction(transaction);
        
        // Step 4: Submit signed transaction to backend
        const submitResult = await apiCall('/wallet/bet/submit', {
            method: 'POST',
            body: JSON.stringify({
                signedTransaction: Array.from(signedTransaction.serialize()),
                betData: {
                    userId: solanaWallet.publicKey,
                    hoodName: hoodName,
                    groupName: groupName,
                    amount: amount,
                    timestamp: Date.now(),
                    appWallet: transactionData.data.appWallet
                }
            })
        });

        console.log('Submit result:', submitResult);

        if (!submitResult.success) {
            throw new Error(submitResult.error || 'Failed to submit bet transaction');
        }

        // Handle different response structures - should now be submitResult.data.txSignature
        const txSignature = submitResult.data?.txSignature || submitResult.txSignature;
        if (!txSignature) {
            console.error('No transaction signature found in response:', submitResult);
            throw new Error('Transaction was processed but no signature was returned');
        }
        
        console.log('Bet transaction confirmed:', txSignature);
        
        // Save bet only after successful transaction
        const bets = loadBets();
        const bet = {
            id: 'bet_' + Date.now() + '_' + Math.random(),
            userId: solanaWallet.publicKey,
            hoodName: hoodName,
            groupName: groupName,
            amount: amount,
            timestamp: Date.now(),
            isActive: true,
            txSignature: txSignature,
            appWallet: transactionData.data.appWallet
        };
        
        bets.push(bet);
        saveBets(bets);
        
        // Add transaction to current fight
        const fights = loadCurrentFights();
        const currentFight = fights.find(fight => 
            fight.groupName === groupName && 
            isGroupInFight(groupName)
        );
        
        if (currentFight) {
            // Create transaction record for the fight
            const transaction = {
                hoodName: hoodName,
                amount: amount,
                walletAddress: solanaWallet.publicKey,
                timestamp: Date.now(),
                txSignature: txSignature
            };
            
            // Add transaction to fight's transaction list
            if (!currentFight.transactions) {
                currentFight.transactions = [];
            }
            currentFight.transactions.push(transaction);
            
            // Update total biddings for the fight
            currentFight.totalBiddings = currentFight.transactions.reduce(
                (total, tx) => total + tx.amount, 0
            );
            
            saveCurrentFights(fights);
            console.log('Added transaction to fight:', transaction);
        }
        
        // Update wallet balance from backend
        await updateWalletBalance();
        
        console.log(`Bet successfully placed! Amount: ${amount} ${tokenInfo.symbol} sent to app wallet, Transaction: ${txSignature}`);
        
        return true;
        
    } catch (error) {
        console.error('Failed to place bet:', error);
        
        if (error.message && error.message.includes('User rejected')) {
            alert('Transaction was cancelled by user.');
        } else if (error.message && error.message.includes('insufficient funds')) {
            alert('Insufficient funds for transaction and fees.');
        } else {
            alert('Failed to place bet. Please try again.\n\nError: ' + error.message);
        }
        
        return false;
    }
}

// Initialize wallet connection on page load
loadWalletFromStorage();

// State management
let isDrawing = false;
let currentPoints = [];
let drawingSource = new ol.source.Vector();
let hoodsSource = new ol.source.Vector();
let bombsSource = new ol.source.Vector();
let activeBombs = new Map(); // Track active bombs by hood index
let lastFightState = new Map(); // Track previous fight states to detect changes

// Hood group schemas
const hoodSchemas = [
    {
        name: "Block A",
        hoods: ["Melrose Park", "River Forest", "Maywood", "ForestPark"]
    },
    {
        name: "Block B", 
        hoods: ["West Garfield park", "East Garfield park", "North Lawndale"]
    },
    {
        name: "Block C",
        hoods: ["Lyons", "Stickney"]
    }
];

// Create the map
const map = new ol.Map({
    target: 'map',
    layers: [
        new ol.layer.Tile({
            source: new ol.source.OSM(),
            className: "ol-bw",
        })
    ],
    view: new ol.View({
        center: ol.proj.fromLonLat([-87.7147, 41.8635]), // Center on Chicago
        zoom: 13
    })
});

// Drawing layer (temporary points while drawing)
const drawingLayer = new ol.layer.Vector({
    source: drawingSource,
    style: new ol.style.Style({
        image: new ol.style.Circle({
            radius: 5,
            fill: new ol.style.Fill({color: 'blue'}),
            stroke: new ol.style.Stroke({color: 'white', width: 2})
        })
    })
});

// Hoods layer (saved polygons)
const hoodsLayer = new ol.layer.Vector({
    source: hoodsSource,
    style: new ol.style.Style({
        stroke: new ol.style.Stroke({
            color: '#ff0000',
            width: 3
        }),
        fill: new ol.style.Fill({
            color: 'rgba(255, 0, 0, 0.1)'
        })
    })
});

// Bombs layer (animated bombs)
const bombsLayer = new ol.layer.Vector({
    source: bombsSource,
    style: function(feature) {
        const state = feature.get('state');
        if (state === 'falling') {
            return new ol.style.Style({
                image: new ol.style.Circle({
                    radius: 8,
                    fill: new ol.style.Fill({color: '#333'}),
                    stroke: new ol.style.Stroke({color: '#fff', width: 2})
                }),
                text: new ol.style.Text({
                    text: '💣',
                    font: '16px Arial',
                    fill: new ol.style.Fill({color: '#000'})
                })
            });
        } else if (state === 'exploding') {
            return new ol.style.Style({
                image: new ol.style.Circle({
                    radius: 20,
                    fill: new ol.style.Fill({color: 'rgba(255, 0, 0, 0.8)'}),
                    stroke: new ol.style.Stroke({color: '#ff0000', width: 3})
                }),
                text: new ol.style.Text({
                    text: '💥',
                    font: '24px Arial',
                    fill: new ol.style.Fill({color: '#fff'})
                })
            });
        }
        return null;
    }
});

// Add layers to map
map.addLayer(drawingLayer);
map.addLayer(hoodsLayer);
map.addLayer(bombsLayer);

// DOM elements
const addHoodBtn = document.getElementById('addHoodBtn');
const stopDrawingBtn = document.getElementById('stopDrawingBtn');
const status = document.getElementById('status');
const modal = document.getElementById('hoodModal');
const hoodNameInput = document.getElementById('hoodNameInput');
const saveHoodBtn = document.getElementById('saveHoodBtn');
const cancelHoodBtn = document.getElementById('cancelHoodBtn');
const hoodsList = document.getElementById('hoodsList');
const groupsList = document.getElementById('groupsList');
const fightHistory = document.getElementById('fightHistory');

// Wallet elements
const connectWalletBtn = document.getElementById('connectWalletBtn');
const disconnectWalletBtn = document.getElementById('disconnectWalletBtn');

// Betting modal elements
const bettingModal = document.getElementById('bettingModal');
const bettingHoodName = document.getElementById('bettingHoodName');
const bettingGroupName = document.getElementById('bettingGroupName');
const betAmountInput = document.getElementById('betAmountInput');
const placeBetBtn = document.getElementById('placeBetBtn');
const cancelBetBtn = document.getElementById('cancelBetBtn');

// Load existing hoods from localStorage
function loadHoodsFromStorage() {
    const hoods = JSON.parse(localStorage.getItem('hoods') || '[]');
    renderHoods(hoods);
    updateHoodsList(hoods);
    updateGroupsList(); // Update groups panel
    updateFightHistory(); // Update fight history panel
}

// Save hoods to localStorage
function saveHoodsToStorage(hoods) {
    localStorage.setItem('hoods', JSON.stringify(hoods));
}

// Render hoods on the map
function renderHoods(hoods) {
    hoodsSource.clear();
    stopAllBombAnimations(); // Stop existing bomb animations
    
    hoods.forEach((hood, index) => {
        if (hood.points && hood.points.length >= 3) {
            // Convert points to map projection and close the polygon
            const projectedCoords = hood.points.map(point => ol.proj.fromLonLat([point.x, point.y]));
            projectedCoords.push(projectedCoords[0]); // Close the polygon
            
            // Create polygon geometry
            const polygon = new ol.geom.Polygon([projectedCoords]);
            
            // Create feature
            const feature = new ol.Feature({
                geometry: polygon,
                name: hood.name
            });
            
            // Add to source
            hoodsSource.addFeature(feature);
        }
    });
    
    // Start bomb animations based on current fights
    setTimeout(() => {
        updateBombAnimations();
    }, 500); // Small delay to ensure hoods are rendered
}

// Update the hoods list panel
function updateHoodsList(hoods) {
    if (hoods.length === 0) {
        hoodsList.innerHTML = '<p class="no-hoods">No hoods saved yet</p>';
        return;
    }
    
    hoodsList.innerHTML = hoods.map((hood, index) => `
        <div class="hood-item">
            <div>
                <div class="hood-name">${hood.name}</div>
                <div class="hood-info">${hood.points.length} points</div>
            </div>
            <button class="delete-hood" onclick="deleteHood(${index})">Delete</button>
        </div>
    `).join('');
}

// Delete hood function
function deleteHood(index) {
    if (confirm('Are you sure you want to delete this hood?')) {
        stopBombsForHood(index); // Stop bombs for this hood
        
        const hoods = JSON.parse(localStorage.getItem('hoods') || '[]');
        hoods.splice(index, 1);
        saveHoodsToStorage(hoods);
        renderHoods(hoods);
        updateHoodsList(hoods);
        updateGroupsList(); // Update groups when hood is deleted
    }
}

// Start drawing mode
function startDrawing() {
    isDrawing = true;
    currentPoints = [];
    drawingSource.clear();
    
    addHoodBtn.style.display = 'none';
    stopDrawingBtn.style.display = 'inline-block';
    status.textContent = 'Click on map to add points for the hood boundary';
}

// Stop drawing mode
function stopDrawing() {
    if (currentPoints.length < 3) {
        alert('You need at least 3 points to create a hood boundary');
        return;
    }
    
    isDrawing = false;
    addHoodBtn.style.display = 'inline-block';
    stopDrawingBtn.style.display = 'none';
    status.textContent = 'Enter hood name to save';
    
    // Show modal
    modal.style.display = 'block';
    hoodNameInput.focus();
}

// Save hood
function saveHood() {
    const name = hoodNameInput.value.trim();
    if (!name) {
        alert('Please enter a hood name');
        return;
    }
    
    // Get existing hoods
    const hoods = JSON.parse(localStorage.getItem('hoods') || '[]');
    
    // Add new hood
    const newHood = {
        name: name,
        points: currentPoints
    };
    hoods.push(newHood);
    
    // Save to localStorage
    saveHoodsToStorage(hoods);
    
    // Re-render hoods
    renderHoods(hoods);
    
    // Update hoods list panel
    updateHoodsList(hoods);
    
    // Update groups panel
    updateGroupsList();
    
    // Reset state
    currentPoints = [];
    drawingSource.clear();
    hoodNameInput.value = '';
    modal.style.display = 'none';
    status.textContent = 'Hood saved! Click "Add new hood" to add another';
}

// Cancel drawing
function cancelDrawing() {
    currentPoints = [];
    drawingSource.clear();
    hoodNameInput.value = '';
    modal.style.display = 'none';
    status.textContent = 'Cancelled. Click "Add new hood" to start drawing';
}

// Bomb animation functions
function getRandomPointInPolygon(polygon) {
    const extent = polygon.getExtent();
    const minX = extent[0];
    const minY = extent[1];
    const maxX = extent[2];
    const maxY = extent[3];
    
    let point;
    let attempts = 0;
    do {
        const x = minX + Math.random() * (maxX - minX);
        const y = minY + Math.random() * (maxY - minY);
        point = [x, y];
        attempts++;
    } while (!polygon.intersectsCoordinate(point) && attempts < 100);
    
    return point;
}

function createBomb(hoodIndex, polygon) {
    const startPoint = getRandomPointInPolygon(polygon);
    const endPoint = [startPoint[0], startPoint[1] - 50]; // Fall 50 pixels down
    
    const bomb = new ol.Feature({
        geometry: new ol.geom.Point(startPoint),
        hoodIndex: hoodIndex,
        state: 'falling',
        startPoint: startPoint,
        endPoint: endPoint,
        startTime: Date.now()
    });
    
    return bomb;
}

function animateBomb(bomb) {
    const fallDuration = 1000; // 1 second fall
    const explosionDuration = 500; // 0.5 second explosion
    const startTime = bomb.get('startTime');
    const currentTime = Date.now();
    const elapsed = currentTime - startTime;
    
    if (elapsed < fallDuration) {
        // Falling animation
        const progress = elapsed / fallDuration;
        const startPoint = bomb.get('startPoint');
        const endPoint = bomb.get('endPoint');
        
        const currentX = startPoint[0];
        const currentY = startPoint[1] - (progress * 50); // Fall down
        
        bomb.getGeometry().setCoordinates([currentX, currentY]);
        bomb.set('state', 'falling');
        
        return true; // Continue animation
    } else if (elapsed < fallDuration + explosionDuration) {
        // Explosion animation
        bomb.set('state', 'exploding');
        return true; // Continue animation
    } else {
        // Animation complete
        return false;
    }
}

function startBombsForHood(hoodIndex, polygon) {
    if (!activeBombs.has(hoodIndex)) {
        activeBombs.set(hoodIndex, []);
    }
    
    const hoodBombs = activeBombs.get(hoodIndex);
    
    // Create 5 bombs with random intervals
    for (let i = 0; i < 5; i++) {
        const randomInterval = Math.random() * 5000 + 2000; // 2-7 seconds
        
        setTimeout(() => {
            if (activeBombs.has(hoodIndex)) { // Check if hood still exists
                launchBomb(hoodIndex, polygon);
            }
        }, randomInterval);
    }
}

function launchBomb(hoodIndex, polygon) {
    const bomb = createBomb(hoodIndex, polygon);
    bombsSource.addFeature(bomb);
    
    const animateFrame = () => {
        if (animateBomb(bomb)) {
            requestAnimationFrame(animateFrame);
        } else {
            // Remove bomb and schedule next one
            bombsSource.removeFeature(bomb);
            
            // Schedule next bomb for this hood
            const nextInterval = Math.random() * 8000 + 3000; // 3-11 seconds
            setTimeout(() => {
                if (activeBombs.has(hoodIndex)) {
                    launchBomb(hoodIndex, polygon);
                }
            }, nextInterval);
        }
    };
    
    requestAnimationFrame(animateFrame);
}

function stopBombsForHood(hoodIndex) {
    if (activeBombs.has(hoodIndex)) {
        activeBombs.delete(hoodIndex);
        
        // Remove any existing bombs for this hood
        const bombsToRemove = [];
        bombsSource.forEachFeature(feature => {
            if (feature.get('hoodIndex') === hoodIndex) {
                bombsToRemove.push(feature);
            }
        });
        
        bombsToRemove.forEach(bomb => {
            bombsSource.removeFeature(bomb);
        });
    }
}

function startAllBombAnimations() {
    const hoods = JSON.parse(localStorage.getItem('hoods') || '[]');
    
    hoodsSource.forEachFeature((feature, index) => {
        const polygon = feature.getGeometry();
        startBombsForHood(index, polygon);
    });
}

function stopAllBombAnimations() {
    activeBombs.clear();
    bombsSource.clear();
}

// Fight management functions
function loadCurrentFights() {
    return JSON.parse(localStorage.getItem('currentFights') || '[]');
}

function saveCurrentFights(fights) {
    localStorage.setItem('currentFights', JSON.stringify(fights));
}

function isGroupInFight(groupName) {
    const fights = loadCurrentFights();
    const now = Date.now();
    
    return fights.some(fight => {
        const endTime = fight.startTime + fight.duration;
        return fight.groupName === groupName && now >= fight.startTime && now <= endTime;
    });
}

function getActiveHoodsInFight() {
    const fights = loadCurrentFights();
    const now = Date.now();
    const activeHoods = [];
    
    fights.forEach(fight => {
        const endTime = fight.startTime + fight.duration;
        if (now >= fight.startTime && now <= endTime) {
            const group = hoodSchemas.find(g => g.name === fight.groupName);
            if (group) {
                activeHoods.push(...group.hoods);
            }
        }
    });
    
    return activeHoods;
}

function startFight(groupName) {
    const fights = loadCurrentFights();
    const now = Date.now();
    const duration = 60000; // 1 minute fight duration
    
    // Remove any existing fight for this group
    const filteredFights = fights.filter(fight => fight.groupName !== groupName);
    
    // Add new fight with totalBiddings and transactions array
    filteredFights.push({
        groupName: groupName,
        startTime: now,
        duration: duration,
        totalBiddings: 0,
        transactions: [] // Array to store all bet transactions for this fight
    });
    
    saveCurrentFights(filteredFights);
    updateGroupsList();
    // Bomb animations will be updated by the 500ms timer automatically
}

function updateGroupsList() {
    groupsList.innerHTML = hoodSchemas.map(group => {
        const savedHoods = JSON.parse(localStorage.getItem('hoods') || '[]');
        const groupHoodCount = group.hoods.filter(hoodName => 
            savedHoods.some(savedHood => savedHood.name === hoodName)
        ).length;
        
        const inFight = isGroupInFight(group.name);
        const fights = loadCurrentFights();
        const currentFight = fights.find(f => f.groupName === group.name);
        
        let statusHTML = '';
        let buttonHTML = '';
        
        if (inFight && currentFight) {
            const now = Date.now();
            const timeLeft = Math.max(0, (currentFight.startTime + currentFight.duration) - now);
            const secondsLeft = Math.ceil(timeLeft / 1000);
            statusHTML = `<div class="fight-status fight-timer">Fighting! ${secondsLeft}s left</div>`;
            buttonHTML = `<button class="start-fight-btn" disabled>In Progress</button>`;
        } else {
            statusHTML = `<div class="fight-status fight-inactive">No active fight</div>`;
            if (groupHoodCount > 0) {
                buttonHTML = `<button class="start-fight-btn" onclick="startFight('${group.name}')">Start Fight</button>`;
            } else {
                buttonHTML = `<button class="start-fight-btn" disabled>No Hoods Available</button>`;
            }
        }
        
        return `
            <div class="group-item">
                <div class="group-name">${group.name}</div>
                <div class="group-hoods">${group.hoods.join(', ')}</div>
                <div class="group-hoods">Available: ${groupHoodCount}/${group.hoods.length}</div>
                ${statusHTML}
                ${buttonHTML}
            </div>
        `;
    }).join('');
}

// Fight history management
function loadFightHistory() {
    return JSON.parse(localStorage.getItem('fightHistory') || '[]');
}

function saveFightHistory(history) {
    localStorage.setItem('fightHistory', JSON.stringify(history));
}

function addFightResult(groupName, winner, timestamp) {
    const history = loadFightHistory();
    history.push({
        groupName: groupName,
        winner: winner,
        timestamp: timestamp,
        id: Date.now() + Math.random() // Unique ID
    });
    saveFightHistory(history);
    updateFightHistory();
}

function updateFightHistory() {
    const history = loadFightHistory();
    
    if (history.length === 0) {
        fightHistory.innerHTML = '<div class="no-history">No fights completed yet</div>';
        return;
    }
    
    // Sort by timestamp (newest first)
    history.sort((a, b) => b.timestamp - a.timestamp);
    
    fightHistory.innerHTML = history.map(fight => {
        const date = new Date(fight.timestamp);
        const timeStr = date.toLocaleTimeString();
        const dateStr = date.toLocaleDateString();
        
        return `
            <div class="history-item">
                <div class="history-group">${fight.groupName}</div>
                <div class="history-winner">Winner: ${fight.winner}</div>
                <div class="history-time">${dateStr} ${timeStr}</div>
            </div>
        `;
    }).join('');
}

function pickWinnerBasedOnBets(groupName) {
    const savedHoods = JSON.parse(localStorage.getItem('hoods') || '[]');
    const group = hoodSchemas.find(g => g.name === groupName);
    
    if (!group) return null;
    
    // Get all hoods in this group that are actually saved
    const availableHoods = group.hoods.filter(hoodName => 
        savedHoods.some(savedHood => savedHood.name === hoodName)
    );
    
    if (availableHoods.length === 0) return null;
    
    // Get fight transactions instead of using old bets system
    const fights = loadCurrentFights();
    const currentFight = fights.find(fight => fight.groupName === groupName);
    
    if (!currentFight || !currentFight.transactions) {
        // Fallback to random winner if no transactions
        const randomIndex = Math.floor(Math.random() * availableHoods.length);
        const randomWinner = availableHoods[randomIndex];
        console.log('No transactions found, random winner selected:', randomWinner);
        return randomWinner;
    }
    
    // Calculate total bets for each hood in this group using fight transactions
    const hoodBetTotals = {};
    
    // Initialize all available hoods with 0 bets
    availableHoods.forEach(hoodName => {
        hoodBetTotals[hoodName] = 0;
    });
    
    // Sum up transactions for each hood in this group
    currentFight.transactions.forEach(transaction => {
        if (availableHoods.includes(transaction.hoodName)) {
            hoodBetTotals[transaction.hoodName] += transaction.amount;
        }
    });
    
    console.log('Bet totals for group', groupName, ':', hoodBetTotals);
    
    // Find the hood with the highest total bets
    let winnerHood = null;
    let maxBets = -1;
    
    for (const [hoodName, totalBets] of Object.entries(hoodBetTotals)) {
        if (totalBets > maxBets) {
            maxBets = totalBets;
            winnerHood = hoodName;
        }
    }
    
    // If no bets were placed, pick a random winner
    if (maxBets === 0) {
        const randomIndex = Math.floor(Math.random() * availableHoods.length);
        winnerHood = availableHoods[randomIndex];
        console.log('No bets placed, random winner selected:', winnerHood);
    } else {
        console.log('Winner based on highest bets:', winnerHood, 'with', maxBets, 'SOL');
    }
    
    return winnerHood;
}

function updateBombAnimations() {
    const savedHoods = JSON.parse(localStorage.getItem('hoods') || '[]');
    const currentFightState = new Map();
    
    // Build current fight state for each group
    hoodSchemas.forEach(group => {
        const inFight = isGroupInFight(group.name);
        currentFightState.set(group.name, inFight);
        
        // Check if fight state changed for this group
        const wasInFight = lastFightState.get(group.name) || false;
        
        if (inFight !== wasInFight) {
            if (inFight) {
                // Fight started - start bomb animations for this group's hoods
                group.hoods.forEach(hoodName => {
                    const hoodIndex = savedHoods.findIndex(hood => hood.name === hoodName);
                    if (hoodIndex !== -1) {
                        const feature = getHoodFeatureByIndex(hoodIndex);
                        if (feature) {
                            const polygon = feature.getGeometry();
                            startBombsForHood(hoodIndex, polygon);
                        }
                    }
                });
            } else {
                // Fight ended - stop bomb animations and record winner
                group.hoods.forEach(hoodName => {
                    const hoodIndex = savedHoods.findIndex(hood => hood.name === hoodName);
                    if (hoodIndex !== -1) {
                        stopBombsForHood(hoodIndex);
                    }
                });
                
                // Pick and record a winner for this fight
                const winner = pickWinnerBasedOnBets(group.name);
                if (winner) {
                    addFightResult(group.name, winner, Date.now());
                    // Distribute winnings to users who bet on the winning hood
                    distributeWinnings(group.name, winner);
                }
            }
        }
    });
    
    // Update last fight state
    lastFightState.clear();
    currentFightState.forEach((value, key) => {
        lastFightState.set(key, value);
    });
}

function getHoodFeatureByIndex(index) {
    let featureIndex = 0;
    let targetFeature = null;
    
    hoodsSource.forEachFeature(feature => {
        if (featureIndex === index) {
            targetFeature = feature;
        }
        featureIndex++;
    });
    
    return targetFeature;
}

// Betting modal functions
function openBettingModal(hoodName, groupName) {
    if (!solanaWallet || !solanaWallet.connected) {
        alert('Please connect your wallet first!');
        return;
    }
    
    bettingHoodName.textContent = hoodName;
    bettingGroupName.textContent = groupName;
    
    // Update wallet display to show current balance
    updateWalletDisplay();
    betAmountInput.value = '';
    
    // Add transaction warning
    const modalContent = document.querySelector('#bettingModal .modal-content');
    let warningDiv = modalContent.querySelector('.transaction-warning');
    if (!warningDiv) {
        warningDiv = document.createElement('div');
        warningDiv.className = 'transaction-warning';
        warningDiv.innerHTML = `
            <div style="background-color: #fff3cd; border: 1px solid #ffeaa7; border-radius: 4px; padding: 10px; margin: 10px 0; font-size: 12px;">
                ⚠️ <strong>Real Transaction:</strong> This will create an actual token transfer on Solana mainnet. 
                You will need to approve it in your wallet and pay network fees (~0.000005 SOL).
                <br><br>
                📝 <strong>Note:</strong> If this is your first time using ${tokenInfo.symbol} tokens, the transaction may also create a token account for you, which requires a small additional fee (~0.002 SOL).
            </div>
        `;
        modalContent.insertBefore(warningDiv, modalContent.querySelector('.modal-buttons'));
    }
    
    bettingModal.style.display = 'block';
}

function closeBettingModal() {
    bettingModal.style.display = 'none';
}

async function handlePlaceBet() {
    const hoodName = bettingHoodName.textContent;
    const groupName = bettingGroupName.textContent;
    const amount = parseFloat(betAmountInput.value);
    
    if (!amount || amount <= 0) {
        alert('Please enter a valid bet amount');
        return;
    }
    
    if (amount < 0.001) {
        alert(`Minimum bet is 0.001 ${tokenInfo.symbol}`);
        return;
    }
    
    // Disable the button to prevent double-clicking
    const placeBetBtn = document.getElementById('placeBetBtn');
    const originalText = placeBetBtn.textContent;
    placeBetBtn.textContent = 'Processing...';
    placeBetBtn.disabled = true;
    
    try {
        const success = await placeBet(hoodName, groupName, amount);
        
        if (success) {
            closeBettingModal();
            // Update total bets for the fight
            const totalBets = getTotalBetsForHood(hoodName);
            updateFightTotalBiddings(groupName, totalBets);
        }
    } catch (error) {
        console.error('Error in handlePlaceBet:', error);
        alert('An error occurred while placing the bet. Please try again.');
    } finally {
        // Re-enable the button
        placeBetBtn.textContent = originalText;
        placeBetBtn.disabled = false;
    }
}

// Hood click handler for betting
function handleHoodClick(feature) {
    const hoodName = feature.get('name');
    if (!hoodName) return;
    
    // Check if this hood is in an active fight
    const activeHoods = getActiveHoodsInFight();
    if (!activeHoods.includes(hoodName)) {
        return; // Hood not in active fight, no betting allowed
    }
    
    // Find which group this hood belongs to
    let groupName = null;
    for (const group of hoodSchemas) {
        if (group.hoods.includes(hoodName)) {
            groupName = group.name;
            break;
        }
    }
    
    if (groupName && isGroupInFight(groupName)) {
        openBettingModal(hoodName, groupName);
    }
}

function updateFightTotalBiddings(groupName, totalBiddings) {
    const fights = loadCurrentFights();
    const fightIndex = fights.findIndex(fight => fight.groupName === groupName);
    
    if (fightIndex !== -1) {
        fights[fightIndex].totalBiddings = totalBiddings;
        saveCurrentFights(fights);
    }
}

async function distributeWinnings(groupName, winnerHoodName) {
    const fights = loadCurrentFights();
    const completedFight = fights.find(fight => fight.groupName === groupName);
    
    if (!completedFight || !completedFight.transactions) {
        console.log('No fight or transactions found for group:', groupName);
        return;
    }
    
    // Get all transactions for the winning hood
    const winningTransactions = completedFight.transactions.filter(
        tx => tx.hoodName === winnerHoodName
    );
    
    // Calculate total amount bet in the entire fight (from all hoods)
    const totalFightBiddings = completedFight.transactions.reduce(
        (total, tx) => total + tx.amount, 0
    );
    
    // Calculate total amount bet on the winning hood only
    const totalWinningHoodBets = winningTransactions.reduce(
        (total, tx) => total + tx.amount, 0
    );
    
    if (winningTransactions.length > 0 && totalFightBiddings > 0 && totalWinningHoodBets > 0) {
        console.log(`Distributing winnings for ${groupName}:`);
        console.log(`- Total fight biddings (all hoods): ${totalFightBiddings} SOL`);
        console.log(`- Total winning hood bets: ${totalWinningHoodBets} SOL`);
        console.log(`- Number of winners: ${winningTransactions.length}`);
        
        // Winners split the ENTIRE pot proportionally based on their share of the winning hood's bets
        for (const transaction of winningTransactions) {
            try {
                // Calculate winner's percentage of the winning hood's total bets
                const winnerPercentageOfWinningHood = transaction.amount / totalWinningHoodBets;
                
                // Calculate winnings as that percentage of the ENTIRE fight pot
                const winnings = winnerPercentageOfWinningHood * totalFightBiddings;
                
                console.log(`Winner ${transaction.walletAddress}:`);
                console.log(`- Bet: ${transaction.amount} SOL`);
                console.log(`- Share of winning hood: ${(winnerPercentageOfWinningHood * 100).toFixed(2)}%`);
                console.log(`- Share of total pot: ${(winnings / totalFightBiddings * 100).toFixed(2)}%`);
                console.log(`- Winnings: ${winnings.toFixed(4)} SOL`);
                
                await sendWinnings(
                    transaction.walletAddress, 
                    winnings, 
                    transaction, 
                    winnerHoodName, 
                    winnerPercentageOfWinningHood,
                    totalFightBiddings
                );
            } catch (error) {
                console.error(`Failed to send winnings to ${transaction.walletAddress}:`, error);
            }
        }
    } else {
        console.log('No valid winning transactions found for', winnerHoodName);
    }
    
    // Mark all bets for this group as inactive (legacy support)
    const bets = loadBets();
    bets.forEach(bet => {
        if (bet.groupName === groupName) {
            bet.isActive = false;
        }
    });
    saveBets(bets);
}

// Send token winnings from app wallet to winner via backend
async function sendWinnings(winnerAddress, amount, originalTransaction, winnerHoodName, winnerPercentage, totalPot) {
    try {
        // Create memo with payout details for tracking
        const memoText = `PAYOUT:${winnerHoodName}:${amount.toFixed(4)}:${(winnerPercentage * 100).toFixed(2)}%:${Date.now()}`;
        
        console.log('Creating payout via backend:', {
            to: winnerAddress,
            amount: amount,
            percentage: (winnerPercentage * 100).toFixed(2) + '%',
            hood: winnerHoodName,
            memo: memoText
        });
        
        // Call backend API to send payout
        const result = await apiCall('/wallet/payout/send', {
            method: 'POST',
            body: JSON.stringify({
                toWalletAddress: winnerAddress,
                amount: amount,
                memo: memoText
            })
        });

        if (!result.success) {
            throw new Error(result.error || 'Failed to send payout');
        }

        const txSignature = result.txSignature;
        console.log(`✅ Payout sent! ${amount.toFixed(4)} ${tokenInfo.symbol} (${(winnerPercentage * 100).toFixed(2)}%) to ${winnerAddress}, TX: ${txSignature}`);
        
        // Show notification to winner if they're currently connected
        if (solanaWallet && solanaWallet.connected && solanaWallet.publicKey === winnerAddress) {
            // Update wallet balance since they received winnings
            await updateWalletBalance();
            
            alert(
                `🎉 CONGRATULATIONS! 🎉\n\n` +
                `You won ${amount.toFixed(4)} ${tokenInfo.symbol}!\n\n` +
                `Winning Hood: ${winnerHoodName}\n` +
                `Your Bet: ${originalTransaction.amount} ${tokenInfo.symbol}\n` +
                `Your Share: ${(winnerPercentage * 100).toFixed(2)}% of winning hood\n` +
                `Total Pot: ${totalPot.toFixed(4)} ${tokenInfo.symbol}\n\n` +
                `Payout Transaction: ${txSignature}\n\n` +
                `View on Solana Explorer:\n` +
                `https://explorer.solana.com/tx/${txSignature}?cluster=mainnet-beta`
            );
        }
        
        return txSignature;
        
    } catch (error) {
        console.error('Failed to send winnings:', error);
        throw error;
    }
}

// Load existing hoods on page load
loadHoodsFromStorage();
updateFightHistory(); // Initialize fight history panel

// Timer to update fight status and bomb animations every 500ms
setInterval(() => {
    updateGroupsList();
    updateBombAnimations(); // Check fights and control bomb animations
}, 500);

// Event listeners
addHoodBtn.addEventListener('click', startDrawing);
stopDrawingBtn.addEventListener('click', stopDrawing);
saveHoodBtn.addEventListener('click', saveHood);
cancelHoodBtn.addEventListener('click', cancelDrawing);
placeBetBtn.addEventListener('click', handlePlaceBet);
cancelBetBtn.addEventListener('click', closeBettingModal);
connectWalletBtn.addEventListener('click', connectWallet);
disconnectWalletBtn.addEventListener('click', disconnectWallet);

// Map click handler
map.on('click', function(evt) {
    if (isDrawing) {
        // Handle drawing mode
        const coordinate = evt.coordinate;
        const lonLat = ol.proj.toLonLat(coordinate);
        
        // Add point to current drawing
        currentPoints.push({ x: lonLat[0], y: lonLat[1] });
        
        // Create visual point
        const point = new ol.geom.Point(coordinate);
        const feature = new ol.Feature(point);
        drawingSource.addFeature(feature);
        
        status.textContent = `Added point ${currentPoints.length}. Click more points or "Stop drawing" when done`;
    } else {
        // Check if user clicked on a hood for betting
        map.forEachFeatureAtPixel(evt.pixel, function(feature, layer) {
            if (layer === hoodsLayer) {
                handleHoodClick(feature);
                return true; // Stop iteration
            }
        });
    }
});

// Close modal when clicking outside
window.addEventListener('click', function(event) {
    if (event.target === modal) {
        cancelDrawing();
    } else if (event.target === bettingModal) {
        closeBettingModal();
    }
});

// Handle Enter key in inputs
hoodNameInput.addEventListener('keypress', function(event) {
    if (event.key === 'Enter') {
        saveHood();
    }
});

betAmountInput.addEventListener('keypress', function(event) {
    if (event.key === 'Enter') {
        handlePlaceBet();
    }
});

// Load existing hoods on page load
loadHoodsFromStorage();
updateFightHistory(); // Initialize fight history panel

// Initialize backend connection on page load
initializeBackendConnection();

// Check for existing wallet connection
const existingWallet = loadWalletFromStorage();
if (existingWallet && existingWallet.connected) {
    // Try to reconnect if wallet was previously connected
    solanaWallet = existingWallet;
    // Update the balance from backend
    updateWalletBalance();
    // Start periodic balance updates
    startBalanceUpdates();
}

updateWalletDisplay(); // Initialize wallet display
