import { Buffer } from 'buffer';
window.Buffer = Buffer;

import * as StellarSdk from '@stellar/stellar-sdk';

// ============================================================
// Configuration
// ============================================================
const CONFIG = {
    networkPassphrase: StellarSdk.Networks.TESTNET,
    rpcUrl: 'https://soroban-testnet.stellar.org',
    friendbotUrl: 'https://friendbot.stellar.org',
    // This will be set after contract deployment
    // Replace with your deployed contract ID
    contractId: 'CDXAILMUDMTOEFNIZRGGH3VRBNVIRR4U32P7DSCYOXSY6VGR6FD5WABE',
};

// Helper to get RPC Server class (handles SDK v13+ changes)
const RpcServer = StellarSdk.rpc?.Server || StellarSdk.SorobanRpc?.Server;
const isSimulationSuccess = StellarSdk.rpc?.isSimulationSuccess || StellarSdk.SorobanRpc?.Api?.isSimulationSuccess;

// ============================================================
// State
// ============================================================
let state = {
    keypair: null,
    server: null,
    contract: null,
    isConnected: false,
};

// ============================================================
// DOM Elements
// ============================================================
const $ = (id) => document.getElementById(id);

const elements = {
    // Status
    contractStatus: $('contract-status'),
    accountStatus: $('account-status'),
    messageCount: $('message-count'),
    // Wallet
    connectWalletBtn: $('connect-wallet-btn'),
    generateWalletBtn: $('generate-wallet-btn'),
    walletInfo: $('wallet-info'),
    publicKey: $('public-key'),
    balance: $('balance'),
    // Modal
    walletModal: $('wallet-modal'),
    modalClose: $('modal-close'),
    connectFreighterBtn: $('connect-freighter-btn'),
    freighterHelp: $('freighter-help'),
    secretKeyInput: $('secret-key-input'),
    connectSecretBtn: $('connect-secret-btn'),
    // Write
    messageInput: $('message-input'),
    charCurrent: $('char-current'),
    sendMessageBtn: $('send-message-btn'),
    // Read
    readAddressInput: $('read-address-input'),
    readMyBtn: $('read-my-btn'),
    readMessageBtn: $('read-message-btn'),
    messageResult: $('message-result'),
    resultContent: $('result-content'),
    // Log
    logContent: $('log-content'),
    clearLogBtn: $('clear-log-btn'),
    // Loading
    loadingOverlay: $('loading-overlay'),
    loadingText: $('loading-text'),
    // Toast
    toastContainer: $('toast-container'),
};

// ============================================================
// Initialization
// ============================================================
async function init() {
    try {
        addLog('info', 'Initializing Stellar Message Board...');

        // Initialize Soroban RPC server
        if (!RpcServer) {
            throw new Error('RPC Server not available. Check Stellar SDK version.');
        }
        state.server = new RpcServer(CONFIG.rpcUrl);

        // Show contract status
        if (CONFIG.contractId && CONFIG.contractId !== 'CONTRACT_ID_PLACEHOLDER') {
            elements.contractStatus.textContent = shortenAddress(CONFIG.contractId);
            addLog('success', `Contract loaded: ${shortenAddress(CONFIG.contractId)}`);
            
            // Load message count (don't await, let it load in background)
            updateMessageCount().then(() => {
                addLog('info', 'Message count loaded');
            }).catch(err => {
                addLog('warning', `Could not load message count: ${err.message}`);
            });
            
            // Enable read button since reading doesn't require a wallet
            elements.readMessageBtn.disabled = false;
        } else {
            elements.contractStatus.textContent = 'Not deployed yet';
            addLog('warning', 'Contract not deployed. Deploy your contract and update the contractId in main.js');
        }

        // Setup event listeners
        setupEventListeners();
        
        // Debug Freighter
        setTimeout(debugFreighter, 1000);
        
        // Start polling for Freighter
        pollForFreighter();
        
        // Add localhost warning if applicable
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            addLog('info', 'Running on localhost - make sure Freighter has site permissions');
        }
        
        // Also listen for Freighter injection
        window.addEventListener('freighter:connected', () => {
            addLog('info', 'Freighter connected event received');
            updateFreighterUI();
        });
        
        // Expose debug function globally
        window.debugFreighter = debugFreighter;

        addLog('info', 'Ready. Connect or generate a wallet to get started.');
    } catch (error) {
        console.error('Init error:', error);
        addLog('error', `Initialization failed: ${error.message}`);
        elements.contractStatus.textContent = 'Error';
    }
}

// ============================================================
// Event Listeners
// ============================================================
function setupEventListeners() {
    // Check if elements exist before adding listeners
    if (!elements.connectWalletBtn) {
        console.error('Connect wallet button not found!');
        return;
    }

    // Wallet connection
    elements.connectWalletBtn.addEventListener('click', () => {
        addLog('info', 'Opening wallet modal...');
        openWalletModal();
    });
    
    if (elements.modalClose) {
        elements.modalClose.addEventListener('click', closeWalletModal);
    }
    if (elements.walletModal) {
        elements.walletModal.addEventListener('click', (e) => {
            if (e.target === elements.walletModal) closeWalletModal();
        });
    }
    if (elements.connectFreighterBtn) {
        elements.connectFreighterBtn.addEventListener('click', handleConnectFreighter);
    }
    if (elements.connectSecretBtn) {
        elements.connectSecretBtn.addEventListener('click', handleConnectSecretKey);
    }

    // Generate wallet
    if (elements.generateWalletBtn) {
        elements.generateWalletBtn.addEventListener('click', handleGenerateWallet);
    }

    // Message input character count
    if (elements.messageInput) {
        elements.messageInput.addEventListener('input', () => {
            if (elements.charCurrent) {
                elements.charCurrent.textContent = elements.messageInput.value.length;
            }
        });
    }

    // Send message
    if (elements.sendMessageBtn) {
        elements.sendMessageBtn.addEventListener('click', handleSendMessage);
    }

    // Read my address
    if (elements.readMyBtn) {
        elements.readMyBtn.addEventListener('click', () => {
            if (state.keypair) {
                elements.readAddressInput.value = state.keypair.publicKey();
            } else {
                showToast('error', 'Connect a wallet first!');
            }
        });
    }

    // Read message
    if (elements.readMessageBtn) {
        elements.readMessageBtn.addEventListener('click', handleReadMessage);
    }

    // Clear log
    if (elements.clearLogBtn) {
        elements.clearLogBtn.addEventListener('click', () => {
            elements.logContent.innerHTML = '';
            addLog('info', 'Log cleared.');
        });
    }
    
    addLog('info', 'Event listeners attached successfully.');
}

// ============================================================
// Check Freighter Availability
// ============================================================
function isFreighterAvailable() {
    // Freighter can be at window.freighter or window.freighterApi
    const hasFreighter = !!(window.freighter || window.freighterApi);
    console.log('Freighter check:', { 
        hasFreighter, 
        freighter: window.freighter, 
        freighterApi: window.freighterApi 
    });
    return hasFreighter;
}

function getFreighterApi() {
    return window.freighter || window.freighterApi;
}

// Debug function to check all window properties
function debugFreighter() {
    console.log('=== Freighter Debug ===');
    console.log('window.freighter:', window.freighter);
    console.log('window.freighterApi:', window.freighterApi);
    console.log('window.stellar:', window.stellar);
    
    // Check all window properties that might contain 'freight' or 'wallet'
    const walletProps = Object.keys(window).filter(k => 
        k.toLowerCase().includes('freight') || 
        k.toLowerCase().includes('wallet') ||
        k.toLowerCase().includes('stellar')
    );
    console.log('Wallet-related window properties:', walletProps);
    
    // Check if any custom elements were registered
    console.log('Custom elements:', typeof customElements !== 'undefined' ? 'available' : 'not available');
    
    // Check protocol
    console.log('Protocol:', window.location.protocol);
    console.log('Hostname:', window.location.hostname);
    
    // Common issues
    console.log('\n=== Common Issues ===');
    if (window.location.protocol === 'file:') {
        console.log('❌ You are using file:// protocol. Extensions often cannot inject here.');
        console.log('💡 Solution: Use a local server (npm run dev) or HTTPS.');
    }
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        console.log('ℹ️ You are on localhost. Make sure Freighter has permission for this site.');
        console.log('💡 Click the Freighter icon → Settings → Connected sites → Add localhost');
    }
}

function updateFreighterUI() {
    if (!elements.connectFreighterBtn) return;
    
    const isAvailable = isFreighterAvailable();
    const desc = elements.connectFreighterBtn.querySelector('.wallet-option-desc');
    
    if (isAvailable) {
        elements.connectFreighterBtn.style.opacity = '1';
        elements.connectFreighterBtn.style.cursor = 'pointer';
        elements.connectFreighterBtn.disabled = false;
        if (desc) desc.textContent = 'Click to connect';
        if (elements.freighterHelp) elements.freighterHelp.classList.add('hidden');
        addLog('info', 'Freighter wallet detected!');
    } else {
        elements.connectFreighterBtn.style.opacity = '0.5';
        elements.connectFreighterBtn.style.cursor = 'not-allowed';
        elements.connectFreighterBtn.disabled = true;
        if (desc) desc.textContent = 'Not detected - unlock wallet first';
        if (elements.freighterHelp) elements.freighterHelp.classList.remove('hidden');
    }
}

// Poll for Freighter availability (it may load after page load)
function pollForFreighter() {
    let attempts = 0;
    const maxAttempts = 20;
    
    const check = () => {
        attempts++;
        if (isFreighterAvailable()) {
            updateFreighterUI();
            addLog('info', 'Freighter wallet detected');
            return;
        }
        if (attempts < maxAttempts) {
            setTimeout(check, 200);
        }
    };
    
    check();
}

// ============================================================
// Wallet Modal
// ============================================================
function openWalletModal() {
    try {
        if (!elements.walletModal) {
            console.error('Wallet modal element not found!');
            showToast('error', 'Modal not found. Please refresh the page.');
            return;
        }
        
        elements.walletModal.classList.remove('hidden');
        addLog('info', 'Wallet modal opened');
        
        // Update Freighter UI when modal opens
        updateFreighterUI();
    } catch (error) {
        console.error('Error opening modal:', error);
        showToast('error', 'Could not open wallet modal');
    }
}

function closeWalletModal() {
    try {
        if (elements.walletModal) {
            elements.walletModal.classList.add('hidden');
        }
        if (elements.secretKeyInput) {
            elements.secretKeyInput.value = '';
        }
    } catch (error) {
        console.error('Error closing modal:', error);
    }
}

// ============================================================
// Wallet Connection - Freighter
// ============================================================
async function handleConnectFreighter() {
    const freighter = getFreighterApi();
    
    if (!freighter) {
        showToast('error', 'Freighter wallet not detected. Please install the extension and refresh.');
        window.open('https://www.freighter.app/', '_blank');
        return;
    }

    showLoading('Connecting to Freighter...');
    closeWalletModal();

    try {
        addLog('info', 'Requesting Freighter connection...');
        
        // Check if Freighter is connected (available in newer versions)
        let isConnected = false;
        if (typeof freighter.isConnected === 'function') {
            try {
                isConnected = await freighter.isConnected();
            } catch (e) {
                addLog('info', 'isConnected check failed, will try connect directly');
            }
        }
        
        // Request connection
        if (!isConnected && typeof freighter.connect === 'function') {
            await freighter.connect();
        }

        // Get the public key
        addLog('info', 'Requesting public key...');
        const publicKey = await freighter.getPublicKey();
        
        addLog('info', `Got public key: ${shortenAddress(publicKey)}`);
        
        // Create a custom signer for Freighter
        const freighterSigner = {
            publicKey: () => publicKey,
            sign: async (transaction) => {
                const xdr = transaction.toXDR();
                addLog('info', 'Requesting Freighter signature...');
                const signedXdr = await freighter.signTransaction(xdr, {
                    network: CONFIG.networkPassphrase,
                    networkPassphrase: CONFIG.networkPassphrase,
                });
                return StellarSdk.TransactionBuilder.fromXDR(signedXdr, CONFIG.networkPassphrase);
            },
        };

        // Store as our keypair (with custom signer)
        state.keypair = freighterSigner;
        
        addLog('success', `Connected with Freighter: ${shortenAddress(publicKey)}`);
        
        // Show wallet info
        elements.walletInfo.classList.remove('hidden');
        elements.publicKey.textContent = publicKey;
        elements.accountStatus.textContent = shortenAddress(publicKey);
        
        // Add disconnect button
        addDisconnectButton();
        
        // Get balance
        await updateBalance();
        
        // Enable buttons
        state.isConnected = true;
        elements.sendMessageBtn.disabled = CONFIG.contractId === 'CONTRACT_ID_PLACEHOLDER';
        elements.readMessageBtn.disabled = CONFIG.contractId === 'CONTRACT_ID_PLACEHOLDER';
        
        // Update message count
        if (CONFIG.contractId !== 'CONTRACT_ID_PLACEHOLDER') {
            await updateMessageCount();
        }
        
        showToast('success', 'Freighter wallet connected!');
    } catch (error) {
        addLog('error', `Freighter connection failed: ${error.message}`);
        showToast('error', `Failed to connect Freighter: ${error.message}`);
    } finally {
        hideLoading();
    }
}

// ============================================================
// Wallet Connection - Secret Key
// ============================================================
async function handleConnectSecretKey() {
    const secretKey = elements.secretKeyInput.value.trim();
    
    if (!secretKey) {
        showToast('error', 'Please enter your secret key.');
        return;
    }
    
    // Validate secret key format
    if (!secretKey.startsWith('S') || secretKey.length !== 56) {
        showToast('error', 'Invalid secret key format. Must start with S and be 56 characters.');
        return;
    }
    
    showLoading('Connecting wallet...');
    closeWalletModal();
    
    try {
        // Create keypair from secret
        state.keypair = StellarSdk.Keypair.fromSecret(secretKey);
        const publicKey = state.keypair.publicKey();
        
        addLog('info', `Connected wallet: ${shortenAddress(publicKey)}`);
        
        // Show wallet info
        elements.walletInfo.classList.remove('hidden');
        elements.publicKey.textContent = publicKey;
        elements.accountStatus.textContent = shortenAddress(publicKey);
        
        // Add disconnect button
        addDisconnectButton();
        
        // Get balance
        await updateBalance();
        
        // Enable buttons
        state.isConnected = true;
        elements.sendMessageBtn.disabled = CONFIG.contractId === 'CONTRACT_ID_PLACEHOLDER';
        elements.readMessageBtn.disabled = CONFIG.contractId === 'CONTRACT_ID_PLACEHOLDER';
        
        // Update message count
        if (CONFIG.contractId !== 'CONTRACT_ID_PLACEHOLDER') {
            await updateMessageCount();
        }
        
        showToast('success', 'Wallet connected successfully!');
    } catch (error) {
        addLog('error', `Connection failed: ${error.message}`);
        showToast('error', `Invalid secret key: ${error.message}`);
    } finally {
        hideLoading();
    }
}

// ============================================================
// Disconnect Wallet
// ============================================================
function addDisconnectButton() {
    // Remove existing disconnect button if any
    const existingBtn = document.getElementById('disconnect-btn');
    if (existingBtn) existingBtn.remove();
    
    // Create disconnect button
    const disconnectBtn = document.createElement('button');
    disconnectBtn.id = 'disconnect-btn';
    disconnectBtn.className = 'btn btn-full disconnect-btn';
    disconnectBtn.innerHTML = '🔒 Disconnect Wallet';
    disconnectBtn.addEventListener('click', handleDisconnect);
    
    elements.walletInfo.appendChild(disconnectBtn);
}

function handleDisconnect() {
    state.keypair = null;
    state.isConnected = false;
    
    elements.walletInfo.classList.add('hidden');
    elements.publicKey.textContent = '—';
    elements.balance.textContent = '—';
    elements.accountStatus.textContent = 'Not connected';
    elements.messageCount.textContent = '—';
    
    elements.sendMessageBtn.disabled = true;
    elements.readMessageBtn.disabled = true;
    
    addLog('info', 'Wallet disconnected.');
    showToast('info', 'Wallet disconnected.');
}

// ============================================================
// Wallet Generation
// ============================================================
async function handleGenerateWallet() {
    showLoading('Generating wallet & funding via Friendbot...');

    try {
        // Generate random keypair
        state.keypair = StellarSdk.Keypair.random();
        const publicKey = state.keypair.publicKey();

        addLog('info', `Generated wallet: ${shortenAddress(publicKey)}`);

        // Fund via Friendbot
        addLog('info', 'Funding account via Stellar Friendbot...');
        const response = await fetch(`${CONFIG.friendbotUrl}?addr=${publicKey}`);

        if (!response.ok) {
            throw new Error(`Friendbot failed: ${response.status}`);
        }

        addLog('success', 'Account funded with 10,000 test XLM! 🎉');

        // Show wallet info
        elements.walletInfo.classList.remove('hidden');
        elements.publicKey.textContent = publicKey;
        elements.accountStatus.textContent = shortenAddress(publicKey);
        
        // Add disconnect button
        addDisconnectButton();

        // Get balance
        await updateBalance();

        // Enable buttons
        state.isConnected = true;
        elements.sendMessageBtn.disabled = CONFIG.contractId === 'CONTRACT_ID_PLACEHOLDER';
        elements.readMessageBtn.disabled = CONFIG.contractId === 'CONTRACT_ID_PLACEHOLDER';

        // Update message count
        if (CONFIG.contractId !== 'CONTRACT_ID_PLACEHOLDER') {
            await updateMessageCount();
        }

        showToast('success', 'Wallet created and funded!');
    } catch (error) {
        addLog('error', `Wallet error: ${error.message}`);
        showToast('error', `Failed to create wallet: ${error.message}`);
    } finally {
        hideLoading();
    }
}

// ============================================================
// Balance
// ============================================================
async function updateBalance() {
    try {
        const publicKey = state.keypair.publicKey();
        // Use the Horizon API for balance
        const horizonResponse = await fetch(
            `https://horizon-testnet.stellar.org/accounts/${publicKey}`
        );
        
        if (!horizonResponse.ok) {
            if (horizonResponse.status === 404) {
                elements.balance.textContent = 'Account not funded';
                return;
            }
            throw new Error(`HTTP ${horizonResponse.status}`);
        }
        
        const horizonData = await horizonResponse.json();

        if (horizonData.balances) {
            const xlmBalance = horizonData.balances.find(b => b.asset_type === 'native');
            if (xlmBalance) {
                elements.balance.textContent = `${parseFloat(xlmBalance.balance).toFixed(2)} XLM`;
            }
        }
    } catch (error) {
        elements.balance.textContent = 'Error fetching balance';
        addLog('warning', `Balance fetch error: ${error.message}`);
    }
}

// ============================================================
// Smart Contract Interactions
// ============================================================
async function handleSendMessage() {
    const message = elements.messageInput.value.trim();

    if (!message) {
        showToast('error', 'Please enter a message.');
        return;
    }

    if (!state.keypair) {
        showToast('error', 'Connect a wallet first.');
        return;
    }

    showLoading('Sending message to Stellar blockchain...');

    try {
        addLog('info', 'Building transaction...');

        const publicKey = state.keypair.publicKey();
        const account = await state.server.getAccount(publicKey);

        // Build the contract call
        const contract = new StellarSdk.Contract(CONFIG.contractId);

        const transaction = new StellarSdk.TransactionBuilder(account, {
            fee: StellarSdk.BASE_FEE,
            networkPassphrase: CONFIG.networkPassphrase,
        })
            .addOperation(
                contract.call(
                    'set_message',
                    StellarSdk.nativeToScVal(publicKey, { type: 'address' }),
                    StellarSdk.nativeToScVal(message, { type: 'string' })
                )
            )
            .setTimeout(30)
            .build();

        addLog('info', 'Simulating transaction...');

        // Simulate to get the prepared transaction
        const preparedTransaction = await state.server.prepareTransaction(transaction);

        addLog('info', 'Signing transaction...');

        // Sign the transaction (handle both regular keypair and Freighter)
        let signedTransaction;
        if (typeof state.keypair.sign === 'function' && state.keypair.secret) {
            // Regular keypair with secret
            preparedTransaction.sign(state.keypair);
            signedTransaction = preparedTransaction;
        } else if (typeof state.keypair.sign === 'function') {
            // Custom signer (Freighter)
            signedTransaction = await state.keypair.sign(preparedTransaction);
        } else {
            throw new Error('Invalid wallet configuration');
        }

        addLog('info', 'Submitting transaction...');

        // Submit the transaction
        const response = await state.server.sendTransaction(signedTransaction);
        
        const txHash = response.hash;
        const explorerLink = `https://stellar.expert/explorer/testnet/tx/${txHash}`;
        
        addLog('info', `Transaction submitted. Hash: ${shortenAddress(txHash)}`);
        addLog('info', `View on explorer: ${explorerLink}`);

        // Wait for confirmation
        if (response.status === 'PENDING' || response.status === 'pending') {
            addLog('info', 'Waiting for confirmation (this may take 10-30 seconds)...');
            
            try {
                let txResponse = await pollTransaction(txHash);

                if (txResponse.status === 'SUCCESS') {
                    addLog('success', `✅ Message stored on blockchain! TX: ${shortenAddress(txHash)}`);
                    showToast('success', 'Message stored on the blockchain!');
                    elements.messageInput.value = '';
                    elements.charCurrent.textContent = '0';
                    await updateMessageCount();
                    await updateBalance();
                } else {
                    throw new Error(`Transaction ${txResponse.status}`);
                }
            } catch (pollError) {
                // If polling times out, the transaction might still succeed
                // Provide the explorer link so user can check manually
                if (pollError.message.includes('timed out')) {
                    addLog('warning', `⏳ Polling timed out, but transaction may still succeed!`);
                    addLog('info', `Check status: ${explorerLink}`);
                    showToast('info', 'Transaction pending - check explorer for status');
                    
                    // Still clear the input and update UI as if it might succeed
                    elements.messageInput.value = '';
                    elements.charCurrent.textContent = '0';
                    await updateBalance();
                } else {
                    throw pollError;
                }
            }
        } else if (response.status === 'SUCCESS') {
            addLog('success', `✅ Message stored on blockchain! TX: ${shortenAddress(txHash)}`);
            showToast('success', 'Message stored on the blockchain!');
            elements.messageInput.value = '';
            elements.charCurrent.textContent = '0';
            await updateMessageCount();
            await updateBalance();
        } else {
            throw new Error(`Unexpected status: ${response.status}`);
        }
    } catch (error) {
        addLog('error', `Send failed: ${error.message}`);
        showToast('error', `Failed to send message: ${error.message}`);
    } finally {
        hideLoading();
    }
}

async function handleReadMessage() {
    const address = elements.readAddressInput.value.trim();

    if (!address) {
        showToast('error', 'Please enter an address.');
        return;
    }

    // Validate Stellar address
    if (!address.startsWith('G') || address.length !== 56) {
        showToast('error', 'Invalid Stellar address format.');
        return;
    }

    showLoading('Reading message from blockchain...');

    try {
        addLog('info', `Reading message for ${shortenAddress(address)}...`);

        // Use a dummy account for simulation (reading doesn't require signing)
        const dummyKeypair = StellarSdk.Keypair.random();
        const account = await state.server.getAccount(dummyKeypair.publicKey()).catch(() => ({
            id: dummyKeypair.publicKey(),
            sequence: '0',
        }));
        
        const contract = new StellarSdk.Contract(CONFIG.contractId);

        // Build a simple transaction for simulation
        const transaction = new StellarSdk.TransactionBuilder(
            new StellarSdk.Account(dummyKeypair.publicKey(), '0'),
            {
                fee: StellarSdk.BASE_FEE,
                networkPassphrase: CONFIG.networkPassphrase,
            }
        )
            .addOperation(
                contract.call(
                    'get_message',
                    StellarSdk.nativeToScVal(address, { type: 'address' })
                )
            )
            .setTimeout(0)
            .build();

        const simResponse = await state.server.simulateTransaction(transaction);

        if (isSimulationSuccess(simResponse)) {
            const resultValue = simResponse.result?.retval;
            let messageText = '(No message found)';

            if (resultValue) {
                messageText = StellarSdk.scValToNative(resultValue);
                if (!messageText || messageText === '') {
                    messageText = '(No message found for this address)';
                }
            }

            elements.messageResult.classList.remove('hidden');
            elements.resultContent.textContent = messageText;
            addLog('success', `Message retrieved: "${messageText}"`);
        } else {
            throw new Error('Simulation failed');
        }
    } catch (error) {
        addLog('error', `Read failed: ${error.message}`);
        showToast('error', `Failed to read message: ${error.message}`);
    } finally {
        hideLoading();
    }
}

async function updateMessageCount() {
    try {
        // Use a dummy account for simulation
        const dummyKeypair = StellarSdk.Keypair.random();
        const contract = new StellarSdk.Contract(CONFIG.contractId);

        const transaction = new StellarSdk.TransactionBuilder(
            new StellarSdk.Account(dummyKeypair.publicKey(), '0'),
            {
                fee: StellarSdk.BASE_FEE,
                networkPassphrase: CONFIG.networkPassphrase,
            }
        )
            .addOperation(contract.call('get_message_count'))
            .setTimeout(0)
            .build();

        const simResponse = await state.server.simulateTransaction(transaction);

        if (isSimulationSuccess(simResponse)) {
            const count = StellarSdk.scValToNative(simResponse.result?.retval);
            elements.messageCount.textContent = count ?? '0';
        } else {
            elements.messageCount.textContent = '0';
        }
    } catch (error) {
        elements.messageCount.textContent = '—';
        addLog('warning', `Could not fetch message count: ${error.message}`);
    }
}

// ============================================================
// Transaction Polling
// ============================================================
async function pollTransaction(hash, maxAttempts = 40) {
    addLog('info', `Polling for transaction ${shortenAddress(hash)}...`);
    
    for (let i = 0; i < maxAttempts; i++) {
        try {
            const response = await state.server.getTransaction(hash);
            
            // Status can be: SUCCESS, NOT_FOUND, FAILED, or other statuses
            if (response.status === 'SUCCESS') {
                addLog('success', `Transaction confirmed on ledger ${response.ledger}`);
                return response;
            } else if (response.status === 'FAILED') {
                addLog('error', `Transaction failed: ${JSON.stringify(response.resultXdr)}`);
                return response;
            } else if (response.status !== 'NOT_FOUND') {
                // Any other status (ERROR, etc.)
                addLog('warning', `Transaction status: ${response.status}`);
                return response;
            }
            
            // Transaction not found yet, keep polling
            if (i % 5 === 0) {
                addLog('info', `Waiting for confirmation... (${i * 2}s)`);
            }
        } catch (e) {
            // Log error but continue polling
            if (i % 5 === 0) {
                addLog('warning', `Poll error: ${e.message}`);
            }
        }
        
        // Wait 2 seconds before next attempt
        await sleep(2000);
    }
    
    throw new Error(`Transaction timed out after ${maxAttempts * 2} seconds`);
}

// ============================================================
// UI Helpers
// ============================================================
function showLoading(text = 'Processing...') {
    elements.loadingText.textContent = text;
    elements.loadingOverlay.classList.remove('hidden');
}

function hideLoading() {
    elements.loadingOverlay.classList.add('hidden');
}

function showToast(type, message) {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    elements.toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 4000);
}

function addLog(type, message) {
    const entry = document.createElement('div');
    entry.className = `log-entry log-${type}`;

    const time = new Date().toLocaleTimeString('en-US', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });

    entry.innerHTML = `
        <span class="log-time">${time}</span>
        <span class="log-msg">${message}</span>
    `;

    elements.logContent.appendChild(entry);
    elements.logContent.scrollTop = elements.logContent.scrollHeight;
}

function shortenAddress(address) {
    if (!address || address.length < 12) return address;
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

// ============================================================
// Start the app
// ============================================================
document.addEventListener('DOMContentLoaded', init);
