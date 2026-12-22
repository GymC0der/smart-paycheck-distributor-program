// SPDX-License-Identifier: MIT
pragma solidity ^0.8.17;

contract PayrollQuickTest {
    address public owner;
    struct Worker {
        uint256 packagePerMonth;
        uint256 lastPaid;
    }
    mapping(address => Worker) public workers;
    address[] public workerAddresses;

    modifier onlyOwner() {
        require(msg.sender == owner, "Not authorized");
        _;
    }

    constructor() { owner = msg.sender; }

    function setWorker(address _worker, uint256 _packagePerMonth) external onlyOwner {
        if (workers[_worker].packagePerMonth == 0) {
            workerAddresses.push(_worker);
        }
        workers[_worker] = Worker({
            packagePerMonth: _packagePerMonth,
            lastPaid: block.timestamp
        });
    }

    function removeWorker(address _worker) external onlyOwner {
        require(workers[_worker].packagePerMonth != 0, "Worker does not exist");
        delete workers[_worker];
        for (uint256 i = 0; i < workerAddresses.length; i++) {
            if (workerAddresses[i] == _worker) {
                workerAddresses[i] = workerAddresses[workerAddresses.length - 1];
                workerAddresses.pop();
                break;
            }
        }
    }

    function deposit() external payable onlyOwner {}

    function payWorkers() external {
        for (uint256 i = 0; i < workerAddresses.length; i++) {
            address workerAddress = workerAddresses[i];
            Worker storage worker = workers[workerAddress];
            if (block.timestamp >= worker.lastPaid + 60 seconds) {
                require(address(this).balance >= worker.packagePerMonth, "Insufficient funds");
                payable(workerAddress).transfer(worker.packagePerMonth);
                worker.lastPaid = block.timestamp;
            }
        }
    }

    function getBalance() external view returns (uint256) { return address(this).balance; }

    function getWorkerCount() external view returns (uint256) { return workerAddresses.length; }
}
