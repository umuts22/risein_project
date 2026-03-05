# 🌟 Stellar Message Board — Fullstack dApp

A decentralized message board application powered by Stellar Soroban smart contracts. Deployed on Stellar Testnet.

**RiseIn Bootcamp Project**

---

## 📋 Project Description

Stellar Message Board is a fullstack decentralized application (dApp) that allows users to write and read messages on the Stellar blockchain. It demonstrates the integration of Soroban smart contracts with a modern web frontend.

### Key Features

- ✅ **Soroban Smart Contract** — Written in Rust with 3 core functions
- ✅ **Wallet Connection** — Support for Freighter browser extension and secret key
- ✅ **Wallet Generation** — Create new testnet wallets with automatic funding via Friendbot
- ✅ **Write Messages** — Store messages permanently on the blockchain
- ✅ **Read Messages** — Query messages from any Stellar address
- ✅ **Transaction Logs** — Real-time feedback for all operations
- ✅ **Responsive Design** — Modern UI that works on all devices

---

## 📁 Project Structure

```
risein-project/
├── contracts/
│   └── message-board/
│       ├── Cargo.toml          # Rust dependencies
│       └── src/
│           └── lib.rs          # Soroban smart contract code
├── frontend/
│   ├── index.html              # Main HTML page
│   ├── package.json            # Node.js dependencies
│   ├── vite.config.js          # Vite configuration
│   └── src/
│       ├── main.js             # Stellar SDK integration
│       └── style.css           # Styles
└── README.md
```

---

## 🔗 Smart Contract

The Soroban smart contract includes 3 functions:

| Function | Description |
|----------|-------------|
| `set_message(user, message)` | Stores the user's message on the blockchain |
| `get_message(user)` | Reads a specific user's message |
| `get_message_count()` | Returns the total number of messages |

### Contract Details

- **Network**: Stellar Testnet
- **Language**: Rust with Soroban SDK
- **Deployed Contract ID**: `CDXAILMUDMTOEFNIZRGGH3VRBNVIRR4U32P7DSCYOXSY6VGR6FD5WABE`
- **Explorer**: [View on Stellar Expert](https://stellar.expert/explorer/testnet/contract/CDXAILMUDMTOEFNIZRGGH3VRBNVIRR4U32P7DSCYOXSY6VGR6FD5WABE)

---

## 🚀 Setup and Installation

### Prerequisites

Before you begin, ensure you have the following installed:

- **Rust** (latest stable version)
- **Node.js** v18 or higher
- **Stellar CLI** for contract deployment

### 1. Install Rust

```bash
# macOS/Linux
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Windows: Download from https://rustup.rs
```

### 2. Add WASM Target

```bash
rustup target add wasm32-unknown-unknown
```

### 3. Install Stellar CLI

```bash
cargo install --locked stellar-cli
```

### 4. Install Node.js

Download and install from [nodejs.org](https://nodejs.org/) (v18+ recommended)

---

## 🛠️ Building and Deploying the Smart Contract

### Step 1: Build the Contract

```bash
cd contracts/message-board
stellar contract build
```

This will generate a WASM file in `target/wasm32v1-none/release/message_board.wasm`

### Step 2: Generate a Deployer Identity

```bash
stellar keys generate deployer --network testnet
```

### Step 3: Fund the Deployer Account

```bash
# Get the public key
stellar keys address deployer

# Fund via Friendbot (replace with your public key)
curl "https://friendbot.stellar.org/?addr=YOUR_PUBLIC_KEY"
```

### Step 4: Deploy to Testnet

```bash
stellar contract deploy \
  --wasm target/wasm32v1-none/release/message_board.wasm \
  --source deployer \
  --network testnet
```

**Copy the returned Contract ID!** You'll need it for the frontend.

---

## 💻 Running the Frontend

### Step 1: Install Dependencies

```bash
cd frontend
npm install
```

### Step 2: Configure Contract ID

Open `frontend/src/main.js` and update the contract ID:

```javascript
const CONFIG = {
    networkPassphrase: StellarSdk.Networks.TESTNET,
    rpcUrl: 'https://soroban-testnet.stellar.org',
    friendbotUrl: 'https://friendbot.stellar.org',
    contractId: 'YOUR_CONTRACT_ID_HERE',  // <-- Replace this
};
```

### Step 3: Start the Development Server

```bash
npm run dev
```

### Step 4: Open in Browser

Navigate to `http://localhost:3000`

---

## 📖 Usage Guide

### Connecting a Wallet

You have three options to connect:

#### Option 1: Freighter Browser Extension (Recommended)

1. Install [Freighter](https://www.freighter.app/) browser extension
2. Create or import a wallet
3. Switch to Testnet in Freighter settings
4. Click "🔗 Connect Wallet" in the dApp
5. Select Freighter from the modal

**Note**: Make sure to add `localhost:3000` to Freighter's connected sites.

#### Option 2: Secret Key

1. Click "🔗 Connect Wallet"
2. Select "Connect with Secret Key"
3. Enter your Stellar secret key (starts with 'S')

#### Option 3: Generate New Wallet

1. Click "✨ Generate New"
2. A new wallet will be created and funded with 10,000 test XLM
3. The wallet info will be displayed

### Writing a Message

1. Connect your wallet (any method above)
2. Enter your message in the text area (max 256 characters)
3. Click "🚀 Send to Blockchain"
4. Wait for confirmation (10-30 seconds)
5. Check the transaction log for the status

### Reading a Message

1. Enter a Stellar public address (starts with 'G') in the read section
2. Click "🔍 Read from Blockchain"
3. The stored message will be displayed

**Tip**: Click "My Address" to auto-fill your connected wallet address.

---

## 🌐 Testnet Information

- **Network**: Stellar Testnet
- **RPC Endpoint**: `https://soroban-testnet.stellar.org`
- **Horizon API**: `https://horizon-testnet.stellar.org`
- **Explorer**: [stellar.expert/explorer/testnet](https://stellar.expert/explorer/testnet)
- **Friendbot**: Get free test XLM at `https://friendbot.stellar.org`

---

## 🛠️ Technologies Used

| Component | Technology |
|-----------|------------|
| Smart Contract | Rust + Soroban SDK |
| Frontend | Vite + Vanilla JavaScript |
| Blockchain SDK | @stellar/stellar-sdk v13.x |
| Styling | Custom CSS with CSS Variables |
| Network | Stellar Testnet (Soroban) |

---

## 🐛 Troubleshooting

### Freighter Not Detected

1. Make sure Freighter extension is installed and enabled
2. Click the Freighter icon and unlock your wallet
3. Add `localhost:3000` to Freighter's connected sites
4. Refresh the page (F5)

### Transaction Timeout

Soroban transactions can take 10-30 seconds to confirm. The app will show:
- Transaction hash immediately
- Link to Stellar Explorer for manual checking
- Success confirmation when ledger includes the transaction

### "Account not found" Error

The account needs to be funded with test XLM. Use Friendbot:
```bash
curl "https://friendbot.stellar.org/?addr=YOUR_PUBLIC_KEY"
```

---

## 📚 Additional Resources

- [Stellar Documentation](https://developers.stellar.org/)
- [Soroban Smart Contracts](https://soroban.stellar.org/)
- [Stellar SDK JavaScript](https://stellar.github.io/js-stellar-sdk/)
- [Freighter Wallet](https://www.freighter.app/)

---

## 📄 License

This project is part of the RiseIn Bootcamp curriculum.

---

Built with 💜 on [Stellar](https://stellar.org)
