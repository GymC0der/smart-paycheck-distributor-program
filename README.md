# SmartPay — Blockchain Payroll

A responsive, dependency-free dashboard built for Roshan Sinha's [smart-paycheck-distributor-program](https://github.com/GymC0der/smart-paycheck-distributor-program). The dashboard uses the same methods and public getters as the original Solidity Payroll contract.

## Run locally

1. Extract the ZIP.
2. Open index.html in a browser for a local demo, or use a static server (recommended for wallet extensions).
3. To start a static server, open a terminal in this folder and run:

       python -m http.server 8000

   Visit http://localhost:8000.

The landing mode is a local simulation. It starts with three fictional workers and 5 simulated ETH. Add, edit and remove workers, deposit simulated funds, run eligible payroll, advance the demo clock by 30 days and export activity. Demo state is stored locally in the current browser. The reset button returns the demo to its initial state.

## Connect to Ethereum Sepolia

Use this mode only with test ETH. Neither the frontend nor its demo stores a private key or seed phrase. A compatible injected Ethereum wallet is required (for example MetaMask's desktop extension or its in-app browser on mobile).

1. Open https://remix.ethereum.org.
2. Create payment.sol using the included contracts/payment.sol file (original contract logic, reformatted).
3. For a quicker demonstration, use contracts/PayrollQuickTest.sol instead. It preserves the original interface and uses a 60-second interval instead of 30 days.
4. Compile using a compatible Solidity compiler (0.8.17 or later within 0.8.x).
5. Select the injected wallet provider in Deploy & Run Transactions. Switch your wallet to Ethereum Sepolia. Fund the wallet with test ETH from a reputable Sepolia faucet.
6. Deploy the chosen contract in Remix and confirm the transaction in your wallet. Copy its deployed address.
7. Open SmartPay and scroll to Contract settings. Paste the deployed address, select the matching interval, then click Connect on Sepolia. The connected wallet must be the deployer/owner to manage worker records and deposit funds.
8. Register a test worker wallet with a small positive monthly salary in test ETH. Deposit enough test ETH into the contract.
9. Wait the configured interval and click Refresh. Click Run payroll when the worker is eligible. Confirm in your wallet.
10. Inspect the Activity transaction link and verify the receiving test wallet balance.

The address in the original README is available as a convenience in Contract settings. Its network, bytecode and current deployment have not been independently verified. Use a freshly deployed, reviewed test contract for predictable behavior. The app checks there is code at the address and reads expected ABI methods. These checks do not authenticate the code; the address must be trusted by the user. The app deliberately does not support Ethereum mainnet transactions.

The payment interval selection only adjusts the dashboard's eligibility calculation; it does not change the contract on-chain. Choose the correct interval for your deployment. Data is fetched at the latest available block when connecting or refreshing.

## Vercel hosting

Upload or commit the extracted folder contents to your own Git repository. In Vercel, import that repository, set Framework Preset to Other, and use the folder containing index.html as the root directory. No build command, server, environment variables, API keys or database are required. If you keep the files inside a nested folder, set the Root Directory to that folder. Deploy, then visit the generated HTTPS URL. For live mode, open the site in a browser with an injected wallet.

The website itself does not deploy the contract; you deploy it separately in Remix. The existing GitHub repository has not been changed.

## Contract interface

| Method | Purpose |
| --- | --- |
| owner() | Read employer address |
| workerAddresses(index) | Enumerate worker addresses |
| workers(address) | Read salary (wei) and last-paid timestamp |
| getWorkerCount() | Read number of addresses |
| getBalance() | Read available ETH |
| setWorker(address,uint256) | Register or update worker salary |
| removeWorker(address) | Remove worker record |
| deposit() | Send ETH into contract |
| payWorkers() | Trigger payment for eligible workers |

Live mode uses standard Ethereum JSON-RPC via the wallet's EIP-1193 provider. Wei conversion uses integer BigInt arithmetic and ABI calldata selectors are precomputed using Ethereum Keccak-256. The UI requests gas estimation before a transaction. Wallet confirmation remains necessary. A transaction appears pending until a successful receipt is observed.

## Existing contract limitations

- payWorkers() is callable by anyone, while worker management and deposits are owner-only. Calling the payment function cannot change recipients or configured salaries.
- Scheduling is manual. The contract cannot wake up by itself or guarantee payment at a fixed time.
- The payment loop can revert in full if one worker cannot receive ETH or the contract runs out of funds. The loop cost also increases as the worker list grows.
- Updating a worker resets the payment clock. The original contract does not validate a zero salary or zero worker address; the dashboard rejects both. Other callers could still bypass these frontend checks.
- There is no withdrawal function. Never fund this educational contract with real ETH.
- The contract emits no deposit, worker or payroll events. The activity panel records the transactions this browser submits for the selected address, and it is not a complete on-chain history. Pending receipts may require checking the transaction link if the wallet disconnects.
- The demo timeline and amounts are simulated. The testnet interface reads the actual contract state. The simple dashboard accepts up to 250 workers to avoid excessive RPC calls.
- The contract and frontend have not received a professional security audit. The design is for learning and portfolio demonstrations only.

## Project structure

    index.html                       Dashboard
    styles.css                       Responsive dark UI
    app.js                           Demo and wallet integration
    contracts/payment.sol            Original contract logic
    contracts/PayrollQuickTest.sol   60-second test variant
    tests/abi_selectors.py           Ethereum ABI selector verification
    tests/test_logic.cjs             Offline demo and mock-wallet checks
    tests/test_dashboard.py          Optional Chromium browser checks

## Verification

Run the offline tests with:

    python tests/abi_selectors.py
    node tests/test_logic.cjs

For browser checks, install Playwright and Chromium on your own computer:

    python -m pip install playwright
    python -m playwright install chromium
    python tests/test_dashboard.py

The offline tests passed for demo workflows, ETH precision, ABI encoding, simulated contract state updates and receipts, and the wrong-network guard. Browser-render and live blockchain tests were unavailable in the build environment. No real testnet or mainnet transaction was submitted.

## Credits

Original Solidity project by Roshan Sinha. Frontend prepared as an educational extension.
