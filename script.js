// Minimal Transaction class to replace web3.js dependency
class SimpleTransaction {
  constructor(serializedData) {
    this.serializedData = serializedData;
    this.signatures = [];
  }

  static from(serializedData) {
    return new SimpleTransaction(serializedData);
  }

  serialize() {
    return this.serializedData;
  }
}

// Replace the global solanaWeb3 object
const solanaWeb3 = {
  Transaction: SimpleTransaction,
};

// Wallet management and API configuration
let solanaWallet = null;
let currentUser = null;

// Backend API configuration
const API_BASE_URL = "http://localhost:3001/api";

// Token configuration (will be fetched from backend)
let tokenInfo = {
  mint: "F8WARtJ91BLVYuTXGK5MuZEs22zjzLAwVaxgNGHdvGru", // Devnet test token
  symbol: "HOOD",
  decimals: 6,
  name: "Hood Fight Token",
};

// API helper functions
async function apiCall(endpoint, options = {}) {
  try {
    const headers = {
      "Content-Type": "application/json",
      ...options.headers,
    };

    // Add wallet address header if we have a connected wallet
    if (solanaWallet && solanaWallet.publicKey) {
      headers["X-Wallet-Address"] = solanaWallet.publicKey;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      headers,
      ...options,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "API request failed");
    }

    return data;
  } catch (error) {
    console.error("API call failed:", error);
    throw error;
  }
}

// User authentication functions
async function checkUserStatus(walletAddress) {
  try {
    const response = await fetch(`${API_BASE_URL}/user/check`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Wallet-Address": walletAddress,
      },
      body: JSON.stringify({ walletAddress }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Failed to check user status");
    }

    return data;
  } catch (error) {
    console.error("Error checking user status:", error);
    throw error;
  }
}

async function registerWallet(walletAddress) {
  try {
    const response = await fetch(`${API_BASE_URL}/user/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Wallet-Address": walletAddress,
      },
      body: JSON.stringify({ walletAddress }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Failed to register wallet");
    }

    return data;
  } catch (error) {
    console.error("Error registering wallet:", error);
    throw error;
  }
}

async function setUsername(walletAddress, username) {
  try {
    const response = await fetch(`${API_BASE_URL}/user/set-username`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Wallet-Address": walletAddress,
      },
      body: JSON.stringify({ walletAddress, username }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Failed to set username");
    }

    return data;
  } catch (error) {
    console.error("Error setting username:", error);
    throw error;
  }
}

// Initialize backend connection and fetch token info
async function initializeBackendConnection() {
  try {
    // Test backend connection
    const healthResponse = await fetch("http://localhost:3001/health");
    if (!healthResponse.ok) {
      throw new Error("Backend not available");
    }

    const healthData = await healthResponse.json();
    console.log("Backend health:", healthData);

    // Fetch token information from backend
    const tokenResponse = await apiCall("/wallet/token/info");
    if (tokenResponse.success) {
      tokenInfo = tokenResponse.data;
      console.log("Token info loaded:", tokenInfo);
    }

    console.log(`✅ Backend connection established (${healthData.network})`);

    // Show devnet warning
    if (healthData.network === "devnet") {
      console.log("🧪 Running on Solana Devnet - perfect for testing!");
      console.log("💡 Make sure your wallet is connected to devnet");
    }

    return true;
  } catch (error) {
    console.error("Failed to connect to backend:", error);
    alert(
      "Backend server is not available. Please make sure the backend is running on port 3001."
    );
    return false;
  }
}

// Check if Solflare is available
function isSolflareAvailable() {
  const available =
    typeof window.solflare !== "undefined" && window.solflare.connect;
  console.log("Solflare available:", available);
  if (available) {
    console.log("Solflare object:", window.solflare);
  }
  return available;
}

// Connect to Solflare wallet
async function connectWallet() {
  try {
    // Check if user is already connected and authenticated
    if (
      solanaWallet &&
      solanaWallet.connected &&
      currentUser &&
      currentUser.username
    ) {
      console.log("User already authenticated:", currentUser.username);
      updateWalletDisplay();
      return true;
    }

    if (!isSolflareAvailable()) {
      alert(
        "Solflare wallet not detected. Please install Solflare extension from Chrome Web Store or visit solflare.com"
      );
      return false;
    }

    // Check backend connection first
    const backendOk = await initializeBackendConnection();
    if (!backendOk) {
      return false;
    }

    // Show connecting status
    const connectBtn = document.getElementById("connectWalletBtn");
    const originalText = connectBtn.textContent;
    connectBtn.textContent = "Connecting...";
    connectBtn.disabled = true;

    const response = await window.solflare.connect();
    console.log("Solflare connect response:", response);
    console.log("Solflare publicKey after connect:", window.solflare.publicKey);

    // Check if connection was successful
    if (response === true && window.solflare.publicKey) {
      const walletAddress = window.solflare.publicKey.toString();

      solanaWallet = {
        publicKey: walletAddress,
        connected: true,
        balance: 0,
        tokenBalance: 0,
      };

      console.log("Wallet connected to devnet:", walletAddress);

      // Check user authentication status
      connectBtn.textContent = "Checking user...";

      try {
        const userStatus = await checkUserStatus(walletAddress);
        console.log("User status:", userStatus);

        if (
          userStatus.success &&
          userStatus.data.exists &&
          userStatus.data.isAuthenticated
        ) {
          // User is fully authenticated
          currentUser = userStatus.data.user;
          solanaWallet.balance = currentUser.solBalance || 0;
          solanaWallet.tokenBalance = currentUser.tokenBalance || 0;

          // Save wallet info to localStorage
          saveWalletToStorage(solanaWallet);
          saveUserToStorage(currentUser);

          // Start periodic balance updates
          startBalanceUpdates();

          // Update UI
          updateWalletDisplay();

          console.log("User authenticated successfully:", currentUser.username);
          return true;
        } else if (
          userStatus.success &&
          userStatus.data.exists &&
          userStatus.data.requiresUsername
        ) {
          // User exists but needs username
          connectBtn.textContent = "Setup required...";
          await showUsernameModal(walletAddress);
          return false; // Will complete after username is set
        } else if (userStatus.success && userStatus.data.requiresRegistration) {
          // New user - register and then get username
          connectBtn.textContent = "Registering...";

          try {
            await registerWallet(walletAddress);
            console.log("Wallet registered successfully");

            // Now prompt for username
            connectBtn.textContent = "Setup required...";
            await showUsernameModal(walletAddress);
            return false; // Will complete after username is set
          } catch (regError) {
            throw new Error("Failed to register wallet: " + regError.message);
          }
        } else {
          throw new Error("Unexpected user status response");
        }
      } catch (authError) {
        console.error("Authentication error:", authError);

        // Provide more helpful error messages for devnet
        let errorMessage = "Authentication failed: " + authError.message;

        if (authError.message.includes("Failed to register wallet")) {
          errorMessage =
            `Failed to register wallet on devnet. This might be due to:\n\n` +
            `• Network connectivity issues\n` +
            `• Backend database connection problems\n` +
            `• Invalid wallet address format\n\n` +
            `Please check the browser console for more details.`;
        } else if (authError.message.includes("Username")) {
          errorMessage = "Username setup failed: " + authError.message;
        }

        throw new Error(errorMessage);
      }
    } else {
      throw new Error(
        "Failed to get public key from wallet - response: " + response
      );
    }
  } catch (error) {
    console.error("Failed to connect wallet:", error);

    // Reset button state
    const connectBtn = document.getElementById("connectWalletBtn");
    connectBtn.textContent = "Connect Solflare Wallet";
    connectBtn.disabled = false;

    // Reset wallet state
    solanaWallet = null;
    currentUser = null;

    // Show user-friendly error message
    if (error.message && error.message.includes("User rejected")) {
      alert("Wallet connection was cancelled.");
    } else if (
      error.message &&
      error.message.includes("Failed to get public key")
    ) {
      alert(
        "Failed to get wallet address. Please make sure you have approved the connection in Solflare."
      );
    } else {
      alert(
        "Failed to connect wallet. Please make sure Solflare is installed and the backend is running.\n\nError: " +
          error.message
      );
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
    currentUser = null;
    localStorage.removeItem("connectedWallet");
    localStorage.removeItem("currentUser");
    updateWalletDisplay();

    console.log("Wallet disconnected");
  } catch (error) {
    console.error("Error disconnecting wallet:", error);
  }
}

// Username modal functions
function showUsernameModal(walletAddress) {
  return new Promise((resolve, reject) => {
    const modal = document.getElementById("usernameModal");
    const modalWalletAddress = document.getElementById("modalWalletAddress");
    const usernameInput = document.getElementById("usernameInput");
    const saveBtn = document.getElementById("saveUsernameBtn");

    // Display shortened wallet address
    const shortAddress =
      walletAddress.slice(0, 8) + "..." + walletAddress.slice(-8);
    modalWalletAddress.textContent = shortAddress;

    // Clear input
    usernameInput.value = "";
    usernameInput.focus();

    // Show modal
    modal.style.display = "block";

    // Handle save button
    const handleSave = async () => {
      const username = usernameInput.value.trim();

      if (!username) {
        alert("Please enter a username");
        return;
      }

      if (username.length < 3 || username.length > 20) {
        alert("Username must be between 3 and 20 characters");
        return;
      }

      if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        alert("Username can only contain letters, numbers, and underscores");
        return;
      }

      try {
        saveBtn.textContent = "Creating...";
        saveBtn.disabled = true;

        const result = await setUsername(walletAddress, username);

        if (result.success) {
          // Username set successfully, check user status again
          const userStatus = await checkUserStatus(walletAddress);

          if (userStatus.success && userStatus.data.isAuthenticated) {
            currentUser = userStatus.data.user;
            solanaWallet.balance = currentUser.solBalance || 0;
            solanaWallet.tokenBalance = currentUser.tokenBalance || 0;

            // Save to localStorage
            saveWalletToStorage(solanaWallet);
            saveUserToStorage(currentUser);

            // Start balance updates
            startBalanceUpdates();

            // Update UI
            updateWalletDisplay();

            // Hide modal
            modal.style.display = "none";

            console.log(
              "Username set and user authenticated:",
              currentUser.username
            );
            resolve(true);
          } else {
            throw new Error("Failed to authenticate after setting username");
          }
        } else {
          throw new Error(result.error || "Failed to set username");
        }
      } catch (error) {
        console.error("Error setting username:", error);
        alert("Failed to set username: " + error.message);

        saveBtn.textContent = "Create Username";
        saveBtn.disabled = false;
      }
    };

    // Event listeners
    saveBtn.onclick = handleSave;

    usernameInput.onkeypress = (e) => {
      if (e.key === "Enter") {
        handleSave();
      }
    };

    // Handle modal close attempts (prevent closing without username)
    modal.onclick = (e) => {
      if (e.target === modal) {
        alert("You must set a username to continue using the app.");
      }
    };
  });
}

// Get wallet balance from backend API
async function updateWalletBalance() {
  if (!solanaWallet || !solanaWallet.connected || !currentUser) return;

  try {
    // Get balance from backend API (requires authentication)
    const response = await apiCall(`/wallet/${solanaWallet.publicKey}/balance`);

    if (response.success) {
      solanaWallet.balance = response.data.solBalance;
      solanaWallet.tokenBalance = response.data.tokenBalance;

      // Update user object too
      if (currentUser) {
        currentUser.solBalance = response.data.solBalance;
        currentUser.tokenBalance = response.data.tokenBalance;
        saveUserToStorage(currentUser);
      }

      saveWalletToStorage(solanaWallet);
      updateWalletDisplay();

      console.log(
        "Updated wallet balance:",
        response.data.solBalance,
        "SOL,",
        response.data.tokenBalance,
        tokenInfo.symbol
      );
    }
  } catch (error) {
    console.error("Failed to get wallet balance:", error);

    // If it's an authentication error, user might need to reconnect
    if (
      error.message.includes("not found") ||
      error.message.includes("authentication")
    ) {
      console.log("Authentication issue, user may need to reconnect");
      // Don't automatically disconnect, just log the issue
    }

    // Fallback to showing current balance if there's an error
    updateWalletDisplay();
  }
}

// Save wallet to localStorage
function saveWalletToStorage(wallet) {
  localStorage.setItem("connectedWallet", JSON.stringify(wallet));
}

// Save user to localStorage
function saveUserToStorage(user) {
  localStorage.setItem("currentUser", JSON.stringify(user));
}

// Load wallet from localStorage
function loadWalletFromStorage() {
  const stored = localStorage.getItem("connectedWallet");
  if (stored) {
    try {
      solanaWallet = JSON.parse(stored);
      return solanaWallet;
    } catch (error) {
      console.error("Failed to parse stored wallet:", error);
      localStorage.removeItem("connectedWallet");
    }
  }
  return null;
}

// Load user from localStorage
function loadUserFromStorage() {
  const stored = localStorage.getItem("currentUser");
  if (stored) {
    try {
      currentUser = JSON.parse(stored);
      return currentUser;
    } catch (error) {
      console.error("Failed to parse stored user:", error);
      localStorage.removeItem("currentUser");
    }
  }
  return null;
}

// Update wallet display
function updateWalletDisplay() {
  const connectBtn = document.getElementById("connectWalletBtn");
  const walletStatus = document.getElementById("walletStatus");
  const walletInfo = document.getElementById("walletInfo");
  const userName = document.getElementById("userName");
  const userAddress = document.getElementById("userAddress");
  const userBalance = document.getElementById("userBalance");
  const modalUserBalance = document.getElementById("modalUserBalance");

  if (solanaWallet && solanaWallet.connected && currentUser) {
    // Show connected state
    walletStatus.style.display = "none";
    walletInfo.style.display = "block";

    // Display username
    userName.textContent = currentUser.username;

    // Display address (shortened)
    const shortAddress =
      solanaWallet.publicKey.slice(0, 4) +
      "..." +
      solanaWallet.publicKey.slice(-4);
    userAddress.textContent = shortAddress;

    // Display token balance instead of SOL
    const tokenBalanceText = solanaWallet.tokenBalance
      ? solanaWallet.tokenBalance.toFixed(3)
      : "0.000";
    userBalance.textContent = `${tokenBalanceText} ${tokenInfo.symbol}`;
    if (modalUserBalance)
      modalUserBalance.textContent = `${tokenBalanceText} ${tokenInfo.symbol}`;

    // Reset connect button
    connectBtn.textContent = "Connect Solflare Wallet";
    connectBtn.disabled = false;
  } else {
    // Show disconnected state
    walletStatus.style.display = "block";
    walletInfo.style.display = "none";

    // Reset connect button
    connectBtn.textContent = "Connect Solflare Wallet";
    connectBtn.disabled = false;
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
  return JSON.parse(localStorage.getItem("bets") || "[]");
}

function saveBets(bets) {
  localStorage.setItem("bets", JSON.stringify(bets));
}

function getBetsForHood(hoodName) {
  const bets = loadBets();
  return bets.filter((bet) => bet.hoodName === hoodName && bet.isActive);
}

function getTotalBetsForHood(hoodName) {
  const bets = getBetsForHood(hoodName);
  return bets.reduce((total, bet) => total + bet.amount, 0);
}

async function placeBet(hoodName, groupName, amount) {
  if (!solanaWallet || !solanaWallet.connected || !currentUser) {
    alert("Please connect your wallet and complete authentication first!");
    return false;
  }

  if (!currentUser.username) {
    alert("Please complete your registration by setting a username!");
    return false;
  }

  // Check token balance instead of SOL balance
  if (!solanaWallet.tokenBalance || solanaWallet.tokenBalance < amount) {
    if (solanaWallet.tokenBalance === 0) {
      alert(
        `You don't have any ${tokenInfo.symbol} tokens! Please get some ${tokenInfo.symbol} tokens first to place bets.`
      );
    } else {
      alert(
        `Insufficient ${tokenInfo.symbol} balance! You need ${amount} ${
          tokenInfo.symbol
        } to place this bet. You have ${solanaWallet.tokenBalance.toFixed(3)} ${
          tokenInfo.symbol
        }.`
      );
    }
    return false;
  }

  try {
    // Step 1: Create transaction on backend
    const transactionData = await apiCall("/wallet/bet/create", {
      method: "POST",
      body: JSON.stringify({
        fromWallet: solanaWallet.publicKey,
        hoodName: hoodName,
        groupName: groupName,
        amount: amount,
      }),
    });

    if (!transactionData.success) {
      throw new Error(
        transactionData.error || "Failed to create bet transaction"
      );
    }

    console.log("Creating bet transaction:", {
      from: solanaWallet.publicKey,
      to: transactionData.data.appWallet,
      amount: amount,
      tokenAmount: transactionData.data.tokenAmount,
      hood: hoodName,
      group: groupName,
      accountsCreated: transactionData.data.accountsCreated,
    });

    // Step 2: Recreate transaction from serialized data (using our minimal Transaction class)
    const transactionBytes = new Uint8Array(transactionData.data.transaction);
    const transaction = solanaWeb3.Transaction.from(transactionBytes);

    // Step 3: Sign transaction through Solflare
    const signedTransaction = await window.solflare.signTransaction(
      transaction
    );

    // Step 4: Submit signed transaction to backend
    const submitResult = await apiCall("/wallet/bet/submit", {
      method: "POST",
      body: JSON.stringify({
        signedTransaction: Array.from(signedTransaction.serialize()),
        betData: {
          userId: solanaWallet.publicKey,
          hoodName: hoodName,
          groupName: groupName,
          amount: amount,
          timestamp: Date.now(),
          appWallet: transactionData.data.appWallet,
        },
      }),
    });

    console.log("Submit result:", submitResult);

    if (!submitResult.success) {
      throw new Error(submitResult.error || "Failed to submit bet transaction");
    }

    const txSignature =
      submitResult.data?.txSignature || submitResult.txSignature;
    if (!txSignature) {
      console.error(
        "No transaction signature found in response:",
        submitResult
      );
      throw new Error(
        "Transaction was processed but no signature was returned"
      );
    }

    console.log("Bet transaction confirmed:", txSignature);

    // Save bet only after successful transaction
    const bets = loadBets();
    const bet = {
      id: "bet_" + Date.now() + "_" + Math.random(),
      userId: solanaWallet.publicKey,
      hoodName: hoodName,
      groupName: groupName,
      amount: amount,
      timestamp: Date.now(),
      isActive: true,
      txSignature: txSignature,
      appWallet: transactionData.data.appWallet,
    };

    bets.push(bet);
    saveBets(bets);

    // Add transaction to current fight
    const fights = loadCurrentFights();
    const currentFight = fights.find(
      (fight) => fight.groupName === groupName && isGroupInFight(groupName)
    );

    if (currentFight) {
      // Create transaction record for the fight
      const transaction = {
        hoodName: hoodName,
        amount: amount,
        walletAddress: solanaWallet.publicKey,
        timestamp: Date.now(),
        txSignature: txSignature,
      };

      // Add transaction to fight's transaction list
      if (!currentFight.transactions) {
        currentFight.transactions = [];
      }
      currentFight.transactions.push(transaction);

      // Update total biddings for the fight
      currentFight.totalBiddings = currentFight.transactions.reduce(
        (total, tx) => total + tx.amount,
        0
      );

      saveCurrentFights(fights);
      console.log("Added transaction to fight:", transaction);
    }

    // Update wallet balance from backend
    await updateWalletBalance();

    console.log(
      `Bet successfully placed! Amount: ${amount} ${tokenInfo.symbol} sent to app wallet, Transaction: ${txSignature}`
    );

    return true;
  } catch (error) {
    console.error("Failed to place bet:", error);

    if (error.message && error.message.includes("User rejected")) {
      alert("Transaction was cancelled by user.");
    } else if (error.message && error.message.includes("insufficient funds")) {
      alert("Insufficient funds for transaction and fees.");
    } else {
      alert(
        "Failed to place bet. Please try again.\n\nError: " + error.message
      );
    }

    return false;
  }
}

// Initialize wallet connection on page load
loadWalletFromStorage();

// Panel toggle functionality
function togglePanel(panelId) {
  const panel = document.getElementById(panelId);
  const arrow = document.getElementById(panelId.replace("Panel", "Arrow"));

  if (panel && arrow) {
    panel.classList.toggle("collapsed");
    arrow.classList.toggle("collapsed");
  }
}

// Panel dragging functionality
let isDragging = false;
let draggedPanel = null;
let dragOffset = { x: 0, y: 0 };

function initializeDraggablePanels() {
  const panels = [
    { element: document.querySelector(".user-panel"), id: "user-panel" },
    { element: document.querySelector(".hoods-panel"), id: "hoods-panel" },
    { element: document.querySelector(".fights-panel"), id: "fights-panel" },
    { element: document.querySelector(".history-panel"), id: "history-panel" },
  ];

  panels.forEach(({ element, id }) => {
    if (element) {
      const header = element.querySelector(".panel-header");
      if (header) {
        // Load saved position
        loadPanelPosition(element, id);

        // Add drag event listeners
        header.addEventListener("mousedown", (e) => startDrag(e, element, id));

        // Add touch support for mobile devices
        header.addEventListener("touchstart", (e) => {
          const touch = e.touches[0];
          const mouseEvent = new MouseEvent("mousedown", {
            clientX: touch.clientX,
            clientY: touch.clientY,
          });
          startDrag(mouseEvent, element, id);
        });

        // Prevent text selection during drag
        header.addEventListener("selectstart", (e) => e.preventDefault());
      }
    }
  });

  // Global mouse events
  document.addEventListener("mousemove", handleDrag);
  document.addEventListener("mouseup", stopDrag);

  // Global touch events
  document.addEventListener("touchmove", (e) => {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const mouseEvent = new MouseEvent("mousemove", {
        clientX: touch.clientX,
        clientY: touch.clientY,
      });
      handleDrag(mouseEvent);
    }
  });

  document.addEventListener("touchend", () => {
    stopDrag();
  });
}

function startDrag(e, panel, panelId) {
  // Only start drag if not clicking on dropdown arrow
  if (e.target.classList.contains("dropdown-arrow")) {
    return;
  }

  isDragging = true;
  draggedPanel = { element: panel, id: panelId };

  const rect = panel.getBoundingClientRect();
  dragOffset = {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
  };

  // Add dragging styles
  panel.classList.add("panel-dragging");
  panel.querySelector(".panel-header").classList.add("dragging");

  // Prevent text selection
  document.body.style.userSelect = "none";

  e.preventDefault();
}

function handleDrag(e) {
  if (!isDragging || !draggedPanel) return;

  const panel = draggedPanel.element;

  // Calculate new position
  const newX = e.clientX - dragOffset.x;
  const newY = e.clientY - dragOffset.y;

  // Keep panel within viewport bounds
  const maxX = window.innerWidth - panel.offsetWidth;
  const maxY = window.innerHeight - panel.offsetHeight;

  const boundedX = Math.max(0, Math.min(newX, maxX));
  const boundedY = Math.max(0, Math.min(newY, maxY));

  // Apply position
  panel.style.left = boundedX + "px";
  panel.style.top = boundedY + "px";
  panel.style.right = "auto"; // Override right positioning

  e.preventDefault();
}

function stopDrag() {
  if (!isDragging || !draggedPanel) return;

  const panel = draggedPanel.element;

  // Remove dragging styles
  panel.classList.remove("panel-dragging");
  panel.querySelector(".panel-header").classList.remove("dragging");

  // Save position to localStorage
  savePanelPosition(draggedPanel.id, {
    left: panel.style.left,
    top: panel.style.top,
  });

  // Reset
  isDragging = false;
  draggedPanel = null;
  document.body.style.userSelect = "";
}

function savePanelPosition(panelId, position) {
  const positions = JSON.parse(localStorage.getItem("panelPositions") || "{}");
  positions[panelId] = position;
  localStorage.setItem("panelPositions", JSON.stringify(positions));
}

function loadPanelPosition(panel, panelId) {
  const positions = JSON.parse(localStorage.getItem("panelPositions") || "{}");
  const position = positions[panelId];

  if (position && position.left && position.top) {
    panel.style.left = position.left;
    panel.style.top = position.top;
    panel.style.right = "auto"; // Override default right positioning
  }
}

function resetPanelPositions() {
  localStorage.removeItem("panelPositions");
  location.reload(); // Reload to reset to default positions
}

// Hood API functions
async function loadHoodsFromBackend() {
  try {
    const response = await apiCall("/hood");
    if (response.success) {
      return response.data || [];
    } else {
      console.error("Failed to load hoods:", response.error);
      return [];
    }
  } catch (error) {
    console.error("Error loading hoods from backend:", error);
    // Fallback to localStorage for backward compatibility
    return JSON.parse(localStorage.getItem("hoods") || "[]");
  }
}

async function saveHoodToBackend(hoodData) {
  try {
    if (!solanaWallet || !solanaWallet.connected) {
      alert("Please connect your wallet to save hoods!");
      return false;
    }

    const response = await apiCall("/hood", {
      method: "POST",
      body: JSON.stringify({
        name: hoodData.name,
        points: hoodData.points,
      }),
    });

    if (response.success) {
      console.log("Hood saved to backend:", response.data);
      return true;
    } else {
      console.error("Failed to save hood:", response.error);
      alert("Failed to save hood: " + response.error);
      return false;
    }
  } catch (error) {
    console.error("Error saving hood to backend:", error);
    alert("Error saving hood: " + error.message);
    return false;
  }
}

async function deleteHoodFromBackend(hoodId) {
  try {
    if (!solanaWallet || !solanaWallet.connected) {
      alert("Please connect your wallet to delete hoods!");
      return false;
    }

    const response = await apiCall(`/hood/${hoodId}`, {
      method: "DELETE",
    });

    if (response.success) {
      console.log("Hood deleted from backend");
      return true;
    } else {
      console.error("Failed to delete hood:", response.error);
      alert("Failed to delete hood: " + response.error);
      return false;
    }
  } catch (error) {
    console.error("Error deleting hood from backend:", error);
    alert("Error deleting hood: " + error.message);
    return false;
  }
}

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
    hoods: ["Melrose Park", "River Forest", "Maywood", "Forest Park"],
  },
  {
    name: "Block B",
    hoods: ["West Garfield park", "East Garfield park", "North Lawndale"],
  },
  {
    name: "Block C",
    hoods: ["Lyons", "Stickney"],
  },
];

// Create the map
const map = new ol.Map({
  target: "map",
  layers: [
    new ol.layer.Tile({
      source: new ol.source.OSM(),
      className: "ol-bw",
    }),
  ],
  view: new ol.View({
    center: ol.proj.fromLonLat([-87.7147, 41.8635]), // Center on Chicago
    zoom: 13,
  }),
});

// Drawing layer (temporary points while drawing)
const drawingLayer = new ol.layer.Vector({
  source: drawingSource,
  style: new ol.style.Style({
    image: new ol.style.Circle({
      radius: 5,
      fill: new ol.style.Fill({ color: "blue" }),
      stroke: new ol.style.Stroke({ color: "white", width: 2 }),
    }),
  }),
});

// Hoods layer (saved polygons)
const hoodsLayer = new ol.layer.Vector({
  source: hoodsSource,
  style: new ol.style.Style({
    stroke: new ol.style.Stroke({
      color: "#ff0000",
      width: 3,
    }),
    fill: new ol.style.Fill({
      color: "rgba(255, 0, 0, 0.1)",
    }),
  }),
});

// Bombs layer (animated bombs)
const bombsLayer = new ol.layer.Vector({
  source: bombsSource,
  style: function (feature) {
    const state = feature.get("state");
    if (state === "falling") {
      return new ol.style.Style({
        image: new ol.style.Circle({
          radius: 8,
          fill: new ol.style.Fill({ color: "#333" }),
          stroke: new ol.style.Stroke({ color: "#fff", width: 2 }),
        }),
        text: new ol.style.Text({
          text: "💣",
          font: "16px Arial",
          fill: new ol.style.Fill({ color: "#000" }),
        }),
      });
    } else if (state === "exploding") {
      return new ol.style.Style({
        image: new ol.style.Circle({
          radius: 20,
          fill: new ol.style.Fill({ color: "rgba(255, 0, 0, 0.8)" }),
          stroke: new ol.style.Stroke({ color: "#ff0000", width: 3 }),
        }),
        text: new ol.style.Text({
          text: "💥",
          font: "24px Arial",
          fill: new ol.style.Fill({ color: "#fff" }),
        }),
      });
    }
    return null;
  },
});

// Add layers to map
map.addLayer(drawingLayer);
map.addLayer(hoodsLayer);
map.addLayer(bombsLayer);

// DOM elements
const addHoodBtn = document.getElementById("addHoodBtn");
const stopDrawingBtn = document.getElementById("stopDrawingBtn");
const status = document.getElementById("status");
const modal = document.getElementById("hoodModal");
const hoodNameInput = document.getElementById("hoodNameInput");
const saveHoodBtn = document.getElementById("saveHoodBtn");
const cancelHoodBtn = document.getElementById("cancelHoodBtn");
const hoodsList = document.getElementById("hoodsList");
const groupsList = document.getElementById("groupsList");
const fightHistory = document.getElementById("fightHistory");

// Wallet elements
const connectWalletBtn = document.getElementById("connectWalletBtn");
const disconnectWalletBtn = document.getElementById("disconnectWalletBtn");

// Betting modal elements
const bettingModal = document.getElementById("bettingModal");
const bettingHoodName = document.getElementById("bettingHoodName");
const bettingGroupName = document.getElementById("bettingGroupName");
const betAmountInput = document.getElementById("betAmountInput");
const placeBetBtn = document.getElementById("placeBetBtn");
const cancelBetBtn = document.getElementById("cancelBetBtn");

// Faucet functionality
const getTestTokensBtn = document.getElementById("getTestTokensBtn");
const faucetModal = document.getElementById("faucetModal");
const requestTokensBtn = document.getElementById("requestTokensBtn");
const closeFaucetBtn = document.getElementById("closeFaucetBtn");

if (getTestTokensBtn) {
  getTestTokensBtn.addEventListener("click", (e) => {
    e.preventDefault();
    openFaucetModal();
  });
}

if (requestTokensBtn) {
  requestTokensBtn.addEventListener("click", requestFaucetTokens);
}

if (closeFaucetBtn) {
  closeFaucetBtn.addEventListener("click", closeFaucetModal);
}

// Close modal when clicking outside
if (faucetModal) {
  faucetModal.addEventListener("click", (e) => {
    if (e.target === faucetModal) {
      closeFaucetModal();
    }
  });
}

// Faucet functions
function openFaucetModal() {
  if (!solanaWallet || !currentUser) {
    alert("Please connect your wallet and register first!");
    return;
  }

  const faucetModal = document.getElementById("faucetModal");
  const faucetWalletAddress = document.getElementById("faucetWalletAddress");
  const faucetCurrentBalance = document.getElementById("faucetCurrentBalance");

  // Update modal with current info
  faucetWalletAddress.textContent =
    solanaWallet.publicKey.slice(0, 8) +
    "..." +
    solanaWallet.publicKey.slice(-8);
  faucetCurrentBalance.textContent = formatTokenBalance(
    currentUser.tokenBalance || 0
  );

  faucetModal.style.display = "block";
}

function closeFaucetModal() {
  const faucetModal = document.getElementById("faucetModal");
  faucetModal.style.display = "none";
}

async function requestFaucetTokens() {
  if (!solanaWallet || !currentUser) {
    alert("Please connect your wallet and register first!");
    return;
  }

  const requestTokensBtn = document.getElementById("requestTokensBtn");
  const originalText = requestTokensBtn.textContent;

  try {
    requestTokensBtn.disabled = true;
    requestTokensBtn.textContent = "Requesting tokens...";

    const response = await apiCall("/wallet/faucet", {
      method: "POST",
    });

    if (response.success) {
      alert(
        `Success! ${response.data.message}\nTransaction: ${response.data.txSignature}`
      );

      // Update the displayed balance
      const faucetCurrentBalance = document.getElementById(
        "faucetCurrentBalance"
      );
      faucetCurrentBalance.textContent = formatTokenBalance(
        response.data.newBalance
      );

      // Update current user data
      currentUser.tokenBalance = response.data.newBalance;
      localStorage.setItem("currentUser", JSON.stringify(currentUser));

      // Update main balance display if visible
      updateWalletDisplay();

      closeFaucetModal();
    } else {
      throw new Error(response.error || "Failed to request tokens");
    }
  } catch (error) {
    console.error("Error requesting faucet tokens:", error);

    if (error.message.includes("wait") || error.message.includes("seconds")) {
      alert(`Rate limited: ${error.message}`);
    } else {
      alert("Failed to request tokens: " + error.message);
    }
  } finally {
    requestTokensBtn.disabled = false;
    requestTokensBtn.textContent = originalText;
  }
}

function formatTokenBalance(balance) {
  return new Intl.NumberFormat("en-US").format(balance);
}

// Load existing hoods from localStorage
function loadHoodsFromStorage() {
  const hoods = JSON.parse(localStorage.getItem("hoods") || "[]");
  renderHoods(hoods);
  updateHoodsList(hoods);
  updateGroupsList(); // Update groups panel
  updateFightHistory(); // Update fight history panel
}

// Load and render hoods from backend
async function loadAndRenderHoods() {
  try {
    const hoods = await loadHoodsFromBackend();
    renderHoods(hoods);
    updateHoodsList(hoods);
    updateGroupsList(); // Update groups panel
    updateFightHistory(); // Update fight history panel
  } catch (error) {
    console.error("Error loading hoods:", error);
    // Fallback to localStorage if backend fails
    loadHoodsFromStorage();
  }
}

// Save hoods to localStorage
function saveHoodsToStorage(hoods) {
  localStorage.setItem("hoods", JSON.stringify(hoods));
}

// Render hoods on the map
function renderHoods(hoods) {
  hoodsSource.clear();
  stopAllBombAnimations(); // Stop existing bomb animations

  hoods.forEach((hood, index) => {
    if (hood.points && hood.points.length >= 3) {
      // Convert points to map projection and close the polygon
      const projectedCoords = hood.points.map((point) =>
        ol.proj.fromLonLat([point.x, point.y])
      );
      projectedCoords.push(projectedCoords[0]); // Close the polygon

      // Create polygon geometry
      const polygon = new ol.geom.Polygon([projectedCoords]);

      // Create feature
      const feature = new ol.Feature({
        geometry: polygon,
        name: hood.name,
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

  hoodsList.innerHTML = hoods
    .map(
      (hood, index) => `
        <div class="hood-item">
            <div>
                <div class="hood-name">${hood.name}</div>
                <div class="hood-info">${hood.points.length} points</div>
            </div>
            <button class="delete-hood" onclick="deleteHood('${
              hood._id || index
            }', ${index})">Delete</button>
        </div>
    `
    )
    .join("");
}

// Delete hood function
async function deleteHood(hoodId, index) {
  if (confirm("Are you sure you want to delete this hood?")) {
    stopBombsForHood(index); // Stop bombs for this hood

    // If we have a backend hood ID, use the backend API
    if (hoodId && hoodId !== index.toString()) {
      const success = await deleteHoodFromBackend(hoodId);
      if (!success) {
        return; // Error already shown by deleteHoodFromBackend
      }

      // Load and re-render all hoods from backend
      await loadAndRenderHoods();
    } else {
      // Fallback to localStorage for backward compatibility
      const hoods = JSON.parse(localStorage.getItem("hoods") || "[]");
      hoods.splice(index, 1);
      saveHoodsToStorage(hoods);
      renderHoods(hoods);
      updateHoodsList(hoods);
      updateGroupsList(); // Update groups when hood is deleted
    }
  }
}

// Start drawing mode
function startDrawing() {
  isDrawing = true;
  currentPoints = [];
  drawingSource.clear();

  addHoodBtn.style.display = "none";
  stopDrawingBtn.style.display = "inline-block";
  status.textContent = "Click on map to add points for the hood boundary";
}

// Stop drawing mode
function stopDrawing() {
  if (currentPoints.length < 3) {
    alert("You need at least 3 points to create a hood boundary");
    return;
  }

  isDrawing = false;
  addHoodBtn.style.display = "inline-block";
  stopDrawingBtn.style.display = "none";
  status.textContent = "Enter hood name to save";

  // Show modal
  modal.style.display = "block";
  hoodNameInput.focus();
}

// Save hood
async function saveHood() {
  const name = hoodNameInput.value.trim();
  if (!name) {
    alert("Please enter a hood name");
    return;
  }

  // Create new hood object
  const newHood = {
    name: name,
    points: currentPoints,
  };

  // Save to backend
  const success = await saveHoodToBackend(newHood);
  if (!success) {
    return; // Error already shown by saveHoodToBackend
  }

  // Load and re-render all hoods from backend
  await loadAndRenderHoods();

  // Reset state
  currentPoints = [];
  drawingSource.clear();
  hoodNameInput.value = "";
  modal.style.display = "none";
  status.textContent = 'Hood saved! Click "Add new hood" to add another';
}

// Cancel drawing
function cancelDrawing() {
  currentPoints = [];
  drawingSource.clear();
  hoodNameInput.value = "";
  modal.style.display = "none";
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
    state: "falling",
    startPoint: startPoint,
    endPoint: endPoint,
    startTime: Date.now(),
  });

  return bomb;
}

function animateBomb(bomb) {
  const fallDuration = 1000; // 1 second fall
  const explosionDuration = 500; // 0.5 second explosion
  const startTime = bomb.get("startTime");
  const currentTime = Date.now();
  const elapsed = currentTime - startTime;

  if (elapsed < fallDuration) {
    // Falling animation
    const progress = elapsed / fallDuration;
    const startPoint = bomb.get("startPoint");
    const endPoint = bomb.get("endPoint");

    const currentX = startPoint[0];
    const currentY = startPoint[1] - progress * 50; // Fall down

    bomb.getGeometry().setCoordinates([currentX, currentY]);
    bomb.set("state", "falling");

    return true; // Continue animation
  } else if (elapsed < fallDuration + explosionDuration) {
    // Explosion animation
    bomb.set("state", "exploding");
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
      if (activeBombs.has(hoodIndex)) {
        // Check if hood still exists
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
    bombsSource.forEachFeature((feature) => {
      if (feature.get("hoodIndex") === hoodIndex) {
        bombsToRemove.push(feature);
      }
    });

    bombsToRemove.forEach((bomb) => {
      bombsSource.removeFeature(bomb);
    });
  }
}

function startAllBombAnimations() {
  const hoods = JSON.parse(localStorage.getItem("hoods") || "[]");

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
  return JSON.parse(localStorage.getItem("currentFights") || "[]");
}

function saveCurrentFights(fights) {
  localStorage.setItem("currentFights", JSON.stringify(fights));
}

function isGroupInFight(groupName) {
  const fights = loadCurrentFights();
  const now = Date.now();

  return fights.some((fight) => {
    const endTime = fight.startTime + fight.duration;
    return (
      fight.groupName === groupName && now >= fight.startTime && now <= endTime
    );
  });
}

function getActiveHoodsInFight() {
  const fights = loadCurrentFights();
  const now = Date.now();
  const activeHoods = [];

  fights.forEach((fight) => {
    const endTime = fight.startTime + fight.duration;
    if (now >= fight.startTime && now <= endTime) {
      const group = hoodSchemas.find((g) => g.name === fight.groupName);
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
  const filteredFights = fights.filter(
    (fight) => fight.groupName !== groupName
  );

  // Add new fight with totalBiddings and transactions array
  filteredFights.push({
    groupName: groupName,
    startTime: now,
    duration: duration,
    totalBiddings: 0,
    transactions: [], // Array to store all bet transactions for this fight
  });

  saveCurrentFights(filteredFights);
  updateGroupsList();
  // Bomb animations will be updated by the 500ms timer automatically
}

function updateGroupsList() {
  groupsList.innerHTML = hoodSchemas
    .map((group) => {
      const savedHoods = JSON.parse(localStorage.getItem("hoods") || "[]");
      const groupHoodCount = group.hoods.filter((hoodName) =>
        savedHoods.some((savedHood) => savedHood.name === hoodName)
      ).length;

      const inFight = isGroupInFight(group.name);
      const fights = loadCurrentFights();
      const currentFight = fights.find((f) => f.groupName === group.name);

      let statusHTML = "";
      let buttonHTML = "";

      if (inFight && currentFight) {
        const now = Date.now();
        const timeLeft = Math.max(
          0,
          currentFight.startTime + currentFight.duration - now
        );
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
                <div class="group-hoods">${group.hoods.join(", ")}</div>
                <div class="group-hoods">Available: ${groupHoodCount}/${
        group.hoods.length
      }</div>
                ${statusHTML}
                ${buttonHTML}
            </div>
        `;
    })
    .join("");
}

// Fight history management
function loadFightHistory() {
  return JSON.parse(localStorage.getItem("fightHistory") || "[]");
}

function saveFightHistory(history) {
  localStorage.setItem("fightHistory", JSON.stringify(history));
}

function addFightResult(groupName, winner, timestamp) {
  const history = loadFightHistory();
  history.push({
    groupName: groupName,
    winner: winner,
    timestamp: timestamp,
    id: Date.now() + Math.random(), // Unique ID
  });
  saveFightHistory(history);
  updateFightHistory();
}

function updateFightHistory() {
  const history = loadFightHistory();

  if (history.length === 0) {
    fightHistory.innerHTML =
      '<div class="no-history">No fights completed yet</div>';
    return;
  }

  // Sort by timestamp (newest first)
  history.sort((a, b) => b.timestamp - a.timestamp);

  fightHistory.innerHTML = history
    .map((fight) => {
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
    })
    .join("");
}

// Handle fight completion on backend (moved from frontend for security)
async function handleFightCompletion(groupName, fightData) {
  try {
    console.log(`🎯 Sending fight completion to backend: ${groupName}`);

    const response = await apiCall("/wallet/fight/complete", {
      method: "POST",
      body: JSON.stringify({
        groupName: groupName,
        hoodSchemas: hoodSchemas,
        fightData: {
          totalBiddings: fightData.totalBiddings || 0,
          transactions: fightData.transactions || [],
        },
      }),
    });

    if (response.success) {
      const { winner, winnersCount, totalPayoutAmount, payoutDetails } =
        response.data;

      console.log(`🏆 Fight completed successfully!`);
      console.log(`📈 Winner: ${winner}`);
      console.log(`💰 Winners paid: ${winnersCount}`);
      console.log(`💸 Total payouts: ${totalPayoutAmount.toFixed(4)} HOOD`);

      // Add result to local fight history
      addFightResult(groupName, winner, Date.now());

      // Show notification if current user won
      const currentUserPayouts = payoutDetails.filter(
        (detail) =>
          detail.walletAddress === solanaWallet?.publicKey &&
          detail.status === "success"
      );

      if (currentUserPayouts.length > 0 && solanaWallet?.connected) {
        const userPayout = currentUserPayouts[0];

        // Update wallet balance since user received winnings
        await updateWalletBalance();

        // Show winner notification
        alert(
          `🎉 CONGRATULATIONS! 🎉\n\n` +
            `You won ${userPayout.amount.toFixed(4)} HOOD tokens!\n\n` +
            `Winning Hood: ${winner}\n` +
            `Your Bet: ${userPayout.originalBet} HOOD\n` +
            `Your Share: ${(userPayout.percentage * 100).toFixed(
              2
            )}% of winning hood\n` +
            `Transaction: ${userPayout.txSignature}\n\n` +
            `🎊 Congratulations on your victory! 🎊`
        );
      }
    } else {
      console.error("Fight completion failed:", response.error);
      // Still add a result even if backend processing failed
      // Fallback to random winner for UI purposes
      const group = hoodSchemas.find((g) => g.name === groupName);
      if (group) {
        const randomWinner =
          group.hoods[Math.floor(Math.random() * group.hoods.length)];
        addFightResult(groupName, randomWinner, Date.now());
      }
    }
  } catch (error) {
    console.error("Error handling fight completion:", error);
    // Fallback for UI - still show a result
    const group = hoodSchemas.find((g) => g.name === groupName);
    if (group) {
      const randomWinner =
        group.hoods[Math.floor(Math.random() * group.hoods.length)];
      addFightResult(groupName, randomWinner, Date.now());
    }
  }
}

function getHoodFeatureByIndex(index) {
  let featureIndex = 0;
  let targetFeature = null;

  hoodsSource.forEachFeature((feature) => {
    if (featureIndex === index) {
      targetFeature = feature;
    }
    featureIndex++;
  });

  return targetFeature;
}

function updateBombAnimations() {
  const savedHoods = JSON.parse(localStorage.getItem("hoods") || "[]");
  const currentFightState = new Map();

  // Build current fight state for each group
  hoodSchemas.forEach((group) => {
    const inFight = isGroupInFight(group.name);
    currentFightState.set(group.name, inFight);

    // Check if fight state changed for this group
    const wasInFight = lastFightState.get(group.name) || false;

    if (inFight !== wasInFight) {
      if (inFight) {
        // Fight started - start bomb animations for this group's hoods
        group.hoods.forEach((hoodName) => {
          const hoodIndex = savedHoods.findIndex(
            (hood) => hood.name === hoodName
          );
          if (hoodIndex !== -1) {
            const feature = getHoodFeatureByIndex(hoodIndex);
            if (feature) {
              const polygon = feature.getGeometry();
              startBombsForHood(hoodIndex, polygon);
            }
          }
        });
      } else {
        // Fight ended - stop bomb animations and handle winner/payouts on backend
        group.hoods.forEach((hoodName) => {
          const hoodIndex = savedHoods.findIndex(
            (hood) => hood.name === hoodName
          );
          if (hoodIndex !== -1) {
            stopBombsForHood(hoodIndex);
          }
        });

        // Send fight completion to backend for winner selection and payouts
        const fights = loadCurrentFights();
        const currentFight = fights.find(
          (fight) => fight.groupName === group.name
        );
        if (currentFight) {
          handleFightCompletion(group.name, currentFight);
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

// Betting modal functions
function openBettingModal(hoodName, groupName) {
  if (!solanaWallet || !solanaWallet.connected || !currentUser) {
    alert("Please connect your wallet and complete authentication first!");
    return;
  }

  if (!currentUser.username) {
    alert("Please complete your registration by setting a username!");
    return;
  }

  bettingHoodName.textContent = hoodName;
  bettingGroupName.textContent = groupName;

  // Update wallet display to show current balance
  updateWalletDisplay();
  betAmountInput.value = "";

  // Add transaction warning
  const modalContent = document.querySelector("#bettingModal .modal-content");
  let warningDiv = modalContent.querySelector(".transaction-warning");
  if (!warningDiv) {
    warningDiv = document.createElement("div");
    warningDiv.className = "transaction-warning";
    warningDiv.innerHTML = `
            <div style="background-color: #fff3cd; border: 1px solid #ffeaa7; border-radius: 4px; padding: 10px; margin: 10px 0; font-size: 12px;">
                ⚠️ <strong>Real Transaction:</strong> This will create an actual token transfer on Solana mainnet. 
                You will need to approve it in your wallet and pay network fees (~0.000005 SOL).
                <br><br>
                📝 <strong>Note:</strong> If this is your first time using ${tokenInfo.symbol} tokens, the transaction may also create a token account for you, which requires a small additional fee (~0.002 SOL).
            </div>
        `;
    modalContent.insertBefore(
      warningDiv,
      modalContent.querySelector(".modal-buttons")
    );
  }

  bettingModal.style.display = "block";
}

function closeBettingModal() {
  bettingModal.style.display = "none";
}

async function handlePlaceBet() {
  const hoodName = bettingHoodName.textContent;
  const groupName = bettingGroupName.textContent;
  const amount = parseFloat(betAmountInput.value);

  if (!amount || amount <= 0) {
    alert("Please enter a valid bet amount");
    return;
  }

  if (amount < 0.001) {
    alert(`Minimum bet is 0.001 ${tokenInfo.symbol}`);
    return;
  }

  // Disable the button to prevent double-clicking
  const placeBetBtn = document.getElementById("placeBetBtn");
  const originalText = placeBetBtn.textContent;
  placeBetBtn.textContent = "Processing...";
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
    console.error("Error in handlePlaceBet:", error);
    alert("An error occurred while placing the bet. Please try again.");
  } finally {
    // Re-enable the button
    placeBetBtn.textContent = originalText;
    placeBetBtn.disabled = false;
  }
}

// Hood click handler for betting
function handleHoodClick(feature) {
  const hoodName = feature.get("name");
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
  const fightIndex = fights.findIndex((fight) => fight.groupName === groupName);

  if (fightIndex !== -1) {
    fights[fightIndex].totalBiddings = totalBiddings;
    saveCurrentFights(fights);
  }
}

// Initialize all panels and event listeners
function initializePanels() {
  // Initialize draggable panel functionality
  initializeDraggablePanels();

  // Set up button event listeners
  if (addHoodBtn) {
    addHoodBtn.addEventListener("click", startDrawing);
  }

  if (stopDrawingBtn) {
    stopDrawingBtn.addEventListener("click", stopDrawing);
  }

  if (connectWalletBtn) {
    connectWalletBtn.addEventListener("click", connectWallet);
  }

  if (disconnectWalletBtn) {
    disconnectWalletBtn.addEventListener("click", disconnectWallet);
  }

  // Reset panels button
  const resetPanelsBtn = document.getElementById("resetPanelsBtn");
  if (resetPanelsBtn) {
    resetPanelsBtn.addEventListener("click", resetPanelPositions);
  }

  // Modal event listeners
  if (saveHoodBtn) {
    saveHoodBtn.addEventListener("click", saveHood);
  }

  if (cancelHoodBtn) {
    cancelHoodBtn.addEventListener("click", cancelDrawing);
  }

  if (placeBetBtn) {
    placeBetBtn.addEventListener("click", handlePlaceBet);
  }

  if (cancelBetBtn) {
    cancelBetBtn.addEventListener("click", closeBettingModal);
  }

  // Close modals when clicking outside
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        cancelDrawing();
      }
    });
  }

  if (bettingModal) {
    bettingModal.addEventListener("click", (e) => {
      if (e.target === bettingModal) {
        closeBettingModal();
      }
    });
  }

  // Map click event for drawing points and hood betting
  map.on("click", function (evt) {
    if (isDrawing) {
      // Add point while drawing
      const coord = evt.coordinate;
      const lonLat = ol.proj.toLonLat(coord);

      currentPoints.push({ x: lonLat[0], y: lonLat[1] });

      // Add visual point
      const point = new ol.Feature({
        geometry: new ol.geom.Point(coord),
      });
      drawingSource.addFeature(point);

      status.textContent = `${currentPoints.length} points added. Need at least 3 to complete.`;
    } else {
      // Check for hood clicks for betting
      const pixel = map.getEventPixel(evt.originalEvent);
      const features = map.getFeaturesAtPixel(pixel);

      if (features && features.length > 0) {
        const feature = features[0];
        if (feature.get("name")) {
          handleHoodClick(feature);
        }
      }
    }
  });

  // Timer to update fight status and bomb animations
  setInterval(() => {
    updateGroupsList(); // Update fight timers
    updateBombAnimations(); // Update bomb animations based on fight status
  }, 500); // Update every 500ms for smooth countdown

  console.log("✅ Panels and event listeners initialized");
}

// Load existing hoods on page load
initializePanels();
loadAndRenderHoods();
updateFightHistory(); // Initialize fight history panel

// Initialize backend connection on page load
initializeBackendConnection();

// Check for existing wallet connection
const existingWallet = loadWalletFromStorage();
const existingUser = loadUserFromStorage();

if (
  existingWallet &&
  existingWallet.connected &&
  existingUser &&
  existingUser.username
) {
  // Try to reconnect if wallet and user were previously connected
  solanaWallet = existingWallet;
  currentUser = existingUser;

  console.log("Restoring stored session for user:", currentUser.username);
  updateWalletDisplay();
  startBalanceUpdates();

  // Verify user is still authenticated in background (don't wait for it)
  checkUserStatus(solanaWallet.publicKey)
    .then((userStatus) => {
      if (userStatus.success && userStatus.data.isAuthenticated) {
        console.log("✅ Stored user session verified as valid");
        // Update the balance from backend
        updateWalletBalance();
      } else {
        console.log("❌ Stored user session is no longer valid, clearing...");
        // Clear stored data
        solanaWallet = null;
        currentUser = null;
        localStorage.removeItem("connectedWallet");
        localStorage.removeItem("currentUser");
        stopBalanceUpdates();
        updateWalletDisplay();
      }
    })
    .catch((error) => {
      console.error("Error during initialization:", error);
    });
}
