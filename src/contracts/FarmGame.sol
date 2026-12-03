pragma solidity ^0.5.0;

contract FarmGame {
    // Crop types: 0 = empty plot, 1 = wheat, 2 = corn
    uint8 public constant CROP_TYPES = 2;
    uint256 public constant GROWTH_TIME = 60; // seconds
    uint256 public constant SEED_PRICE = 0.01 ether; // price of one crop
    uint256 public constant REWARD = 0.02 ether;     // interest earned by planting it
    uint256 public constant PAYOUT = SEED_PRICE + REWARD; // paid at harvest

    struct Plot {
        address owner;
        uint8 crop;
        uint256 plantedAt;
        bool listed;
    }

    struct Listing {
        address payable seller;
        bool isPlot;
        uint256 plotId;   // used when isPlot is true
        uint8 crop;       // used when isPlot is false
        uint256 amount;   // used when isPlot is false
        uint256 price;    // in wei, for the whole listing
        bool active;
    }

    address payable public admin;
    uint256 public plotPrice = 0.01 ether;
    uint256 public reserved; // ETH promised to crops that are growing
    Plot[] public plots;
    Listing[] public listings;
    mapping(address => mapping(uint8 => uint256)) public inventory;

    event PlotBought(address indexed owner, uint256 plotId);
    event CropBought(address indexed owner, uint8 crop);
    event Planted(address indexed owner, uint256 plotId, uint8 crop);
    event Harvested(address indexed owner, uint256 plotId, uint8 crop, uint256 payout);
    event Listed(address indexed seller, uint256 listingId);
    event Cancelled(uint256 listingId);
    event Sold(address indexed seller, address indexed buyer, uint256 listingId);

    constructor() public {
        admin = msg.sender;
    }

    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin");
        _;
    }

    modifier onlyPlotOwner(uint256 plotId) {
        require(plots[plotId].owner == msg.sender, "Not your plot");
        _;
    }

    // ---------- Farming ----------

    function buyPlot() public payable {
        require(msg.value >= plotPrice, "Not enough ETH");
        uint256 plotId = plots.push(Plot(msg.sender, 0, 0, false)) - 1;
        emit PlotBought(msg.sender, plotId);
        refund(plotPrice);
    }

    function buyCrop(uint8 crop) public payable {
        require(crop >= 1 && crop <= CROP_TYPES, "Unknown crop");
        require(msg.value >= SEED_PRICE, "Not enough ETH");
        inventory[msg.sender][crop] += 1;
        emit CropBought(msg.sender, crop);
        refund(SEED_PRICE);
    }

    // uses one crop from the inventory and reserves its payout
    function plant(uint256 plotId, uint8 crop) public onlyPlotOwner(plotId) {
        Plot storage plot = plots[plotId];
        require(!plot.listed, "Plot is listed");
        require(plot.crop == 0, "Plot is busy");
        require(crop >= 1 && crop <= CROP_TYPES, "Unknown crop");
        require(inventory[msg.sender][crop] > 0, "Not enough crops");
        // never promise more than the contract can pay
        require(address(this).balance >= reserved + PAYOUT, "Pool too low");
        inventory[msg.sender][crop] -= 1;
        reserved += PAYOUT;
        plot.crop = crop;
        plot.plantedAt = block.timestamp;
        emit Planted(msg.sender, plotId, crop);
    }

    function harvest(uint256 plotId) public onlyPlotOwner(plotId) {
        Plot storage plot = plots[plotId];
        uint8 crop = plot.crop;
        require(crop != 0, "Nothing planted");
        require(block.timestamp >= plot.plantedAt + GROWTH_TIME, "Not ready");
        plot.crop = 0;
        plot.plantedAt = 0;
        reserved -= PAYOUT;
        emit Harvested(msg.sender, plotId, crop, PAYOUT);
        msg.sender.transfer(PAYOUT);
    }

    // ---------- Marketplace ----------

    function listCrop(uint8 crop, uint256 amount, uint256 price) public {
        require(amount > 0, "Empty listing");
        require(price > 0, "Price is zero");
        require(inventory[msg.sender][crop] >= amount, "Not enough crops");
        // the contract holds the crops until they are sold or cancelled
        inventory[msg.sender][crop] -= amount;
        addListing(Listing(msg.sender, false, 0, crop, amount, price, true));
    }

    function listPlot(uint256 plotId, uint256 price) public onlyPlotOwner(plotId) {
        Plot storage plot = plots[plotId];
        require(!plot.listed, "Plot is listed");
        require(plot.crop == 0, "Plot is busy");
        require(price > 0, "Price is zero");
        plot.listed = true;
        addListing(Listing(msg.sender, true, plotId, 0, 0, price, true));
    }

    function cancelListing(uint256 listingId) public {
        Listing storage listing = listings[listingId];
        require(listing.seller == msg.sender, "Not your listing");
        require(listing.active, "Listing closed");
        listing.active = false;
        if (listing.isPlot) {
            plots[listing.plotId].listed = false;
        } else {
            inventory[msg.sender][listing.crop] += listing.amount;
        }
        emit Cancelled(listingId);
    }

    function buyListing(uint256 listingId) public payable {
        Listing storage listing = listings[listingId];
        require(listing.active, "Listing closed");
        require(listing.seller != msg.sender, "Own listing");
        require(msg.value >= listing.price, "Not enough ETH");

        // update the state before sending ETH (protects against reentrancy)
        listing.active = false;
        if (listing.isPlot) {
            plots[listing.plotId].owner = msg.sender;
            plots[listing.plotId].listed = false;
        } else {
            inventory[msg.sender][listing.crop] += listing.amount;
        }
        emit Sold(listing.seller, msg.sender, listingId);

        listing.seller.transfer(listing.price);
        refund(listing.price);
    }

    // ---------- Admin ----------

    function setPlotPrice(uint256 newPrice) public onlyAdmin {
        plotPrice = newPrice;
    }

    // adds ETH to the reward pool
    function fund() public payable onlyAdmin {
    }

    // everything except the ETH promised to growing crops
    function withdraw() public onlyAdmin {
        admin.transfer(address(this).balance - reserved);
    }

    // ---------- Helpers ----------

    function plotCount() public view returns (uint256) {
        return plots.length;
    }

    function listingCount() public view returns (uint256) {
        return listings.length;
    }

    function addListing(Listing memory listing) private {
        uint256 listingId = listings.push(listing) - 1;
        emit Listed(listing.seller, listingId);
    }

    // sends back anything paid above the cost
    function refund(uint256 cost) private {
        if (msg.value > cost) {
            msg.sender.transfer(msg.value - cost);
        }
    }
}
