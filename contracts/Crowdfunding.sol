// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract Crowdfunding {
    struct Donation {
        address donor;
        uint256 amount;
        bool earlyReward;
    }

    struct Project {
        uint256 id;
        address creator;
        string name;
        string description;
        uint256 goal;
        uint256 deadline;
        uint256 totalRaised;
        uint256 milestoneReleased;
        uint256 earlyRewardCount;
        bool ended;
        bool successful;
        bool creatorWithdrawn;
    }

    uint256 public constant MAX_EARLY_REWARDS = 10;
    uint256 public constant MILESTONE_RELEASE_PERCENT = 25;
    uint256 public constant MAX_MILESTONE_RELEASE_PERCENT = 75;

    uint256 private nextProjectId;
    mapping(uint256 => Project) private projects;
    mapping(uint256 => Donation[]) private projectDonations;
    mapping(uint256 => mapping(address => uint256)) public contributions;
    mapping(uint256 => mapping(address => bool)) public earlyRewardEligible;

    event ProjectCreated(
        uint256 indexed projectId,
        address indexed creator,
        string name,
        uint256 goal,
        uint256 deadline
    );
    event Donated(uint256 indexed projectId, address indexed donor, uint256 amount);
    event ProjectEnded(uint256 indexed projectId, bool successful, uint256 totalRaised);
    event CreatorWithdrawal(uint256 indexed projectId, address indexed creator, uint256 amount);
    event RefundClaimed(uint256 indexed projectId, address indexed donor, uint256 amount);
    event EarlyRewardGranted(uint256 indexed projectId, address indexed donor);
    event MilestoneFundsReleased(
        uint256 indexed projectId,
        address indexed creator,
        uint256 amount,
        uint256 totalReleased
    );

    modifier projectExists(uint256 projectId) {
        require(projectId < nextProjectId, "Project does not exist");
        _;
    }

    function createProject(
        string calldata name,
        string calldata description,
        uint256 goal,
        uint256 deadline
    ) external returns (uint256) {
        require(bytes(name).length > 0, "Name is required");
        require(goal > 0, "Goal must be greater than zero");
        require(deadline > block.timestamp, "Deadline must be in the future");

        uint256 projectId = nextProjectId;
        projects[projectId] = Project({
            id: projectId,
            creator: msg.sender,
            name: name,
            description: description,
            goal: goal,
            deadline: deadline,
            totalRaised: 0,
            milestoneReleased: 0,
            earlyRewardCount: 0,
            ended: false,
            successful: false,
            creatorWithdrawn: false
        });
        nextProjectId++;

        emit ProjectCreated(projectId, msg.sender, name, goal, deadline);
        return projectId;
    }

    function donate(uint256 projectId) external payable projectExists(projectId) {
        Project storage project = projects[projectId];
        require(!project.ended, "Project already ended");
        require(block.timestamp < project.deadline, "Project deadline reached");
        require(msg.value > 0, "Donation must be greater than zero");

        if (contributions[projectId][msg.sender] == 0) {
            bool reward = project.earlyRewardCount < MAX_EARLY_REWARDS;
            if (reward) {
                project.earlyRewardCount++;
                earlyRewardEligible[projectId][msg.sender] = true;
                emit EarlyRewardGranted(projectId, msg.sender);
            }
            projectDonations[projectId].push(Donation({ donor: msg.sender, amount: msg.value, earlyReward: reward }));
        } else {
            Donation[] storage donations = projectDonations[projectId];
            for (uint256 i = 0; i < donations.length; i++) {
                if (donations[i].donor == msg.sender) {
                    donations[i].amount += msg.value;
                    break;
                }
            }
        }

        contributions[projectId][msg.sender] += msg.value;
        project.totalRaised += msg.value;

        emit Donated(projectId, msg.sender, msg.value);
    }

    function releaseMilestoneFunds(uint256 projectId) external projectExists(projectId) {
        Project storage project = projects[projectId];
        require(msg.sender == project.creator, "Only creator can release milestone");
        require(!project.ended, "Project already ended");

        (uint256 amount, ) = getNextMilestoneRelease(projectId);
        require(amount > 0, "No milestone funds available");

        project.milestoneReleased += amount;
        (bool ok, ) = project.creator.call{ value: amount }("");
        require(ok, "Milestone release failed");

        emit MilestoneFundsReleased(projectId, msg.sender, amount, project.milestoneReleased);
    }

    function endProject(uint256 projectId) public projectExists(projectId) {
        Project storage project = projects[projectId];
        require(!project.ended, "Project already ended");
        require(block.timestamp >= project.deadline, "Project deadline not reached");

        project.ended = true;
        project.successful = project.totalRaised >= project.goal;

        emit ProjectEnded(projectId, project.successful, project.totalRaised);
    }

    function withdrawCreatorFunds(uint256 projectId) external projectExists(projectId) {
        Project storage project = projects[projectId];
        require(project.ended, "Project is not ended");
        require(project.successful, "Project did not reach goal");
        require(msg.sender == project.creator, "Only creator can withdraw");
        require(!project.creatorWithdrawn, "Funds already withdrawn");

        project.creatorWithdrawn = true;
        uint256 amount = project.totalRaised - project.milestoneReleased;
        require(amount > 0, "No funds left to withdraw");
        (bool ok, ) = project.creator.call{ value: amount }("");
        require(ok, "Withdrawal failed");

        emit CreatorWithdrawal(projectId, msg.sender, amount);
    }

    function claimRefund(uint256 projectId) external projectExists(projectId) {
        Project storage project = projects[projectId];
        require(project.ended, "Project is not ended");
        require(!project.successful, "Successful project cannot refund");

        uint256 contribution = contributions[projectId][msg.sender];
        require(contribution > 0, "No refundable contribution");

        uint256 refundablePool = project.totalRaised - project.milestoneReleased;
        uint256 amount = (contribution * refundablePool) / project.totalRaised;

        contributions[projectId][msg.sender] = 0;
        Donation[] storage donations = projectDonations[projectId];
        for (uint256 i = 0; i < donations.length; i++) {
            if (donations[i].donor == msg.sender) {
                donations[i].amount = 0;
                break;
            }
        }

        (bool ok, ) = msg.sender.call{ value: amount }("");
        require(ok, "Refund failed");

        emit RefundClaimed(projectId, msg.sender, amount);
    }

    function getProjectCount() external view returns (uint256) {
        return nextProjectId;
    }

    function getProject(uint256 projectId) external view projectExists(projectId) returns (Project memory) {
        return projects[projectId];
    }

    function getDonations(uint256 projectId) external view projectExists(projectId) returns (Donation[] memory) {
        return projectDonations[projectId];
    }

    function getNextMilestoneRelease(
        uint256 projectId
    ) public view projectExists(projectId) returns (uint256 amount, uint256 nextMilestonePercent) {
        Project memory project = projects[projectId];
        if (
            project.ended ||
            project.milestoneReleased >= (project.goal * MAX_MILESTONE_RELEASE_PERCENT) / 100
        ) {
            return (0, 0);
        }

        uint256 raisedPercent = (project.totalRaised * 100) / project.goal;
        uint256 availablePercent = (raisedPercent / MILESTONE_RELEASE_PERCENT) * MILESTONE_RELEASE_PERCENT;
        if (availablePercent > MAX_MILESTONE_RELEASE_PERCENT) {
            availablePercent = MAX_MILESTONE_RELEASE_PERCENT;
        }

        uint256 availableReleaseTarget = (project.goal * availablePercent) / 100;
        uint256 nextReleasedTarget = project.milestoneReleased + ((project.goal * MILESTONE_RELEASE_PERCENT) / 100);
        uint256 maxReleasedTarget = (project.goal * MAX_MILESTONE_RELEASE_PERCENT) / 100;
        if (nextReleasedTarget > availableReleaseTarget) {
            nextReleasedTarget = availableReleaseTarget;
        }
        if (nextReleasedTarget > maxReleasedTarget) {
            nextReleasedTarget = maxReleasedTarget;
        }
        if (nextReleasedTarget <= project.milestoneReleased) {
            return (0, 0);
        }

        amount = nextReleasedTarget - project.milestoneReleased;
        nextMilestonePercent = (nextReleasedTarget * 100) / project.goal;
    }
}
