
const crypto = require("crypto");
const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { z } = require("zod");

const Restaurant = require("../models/Restaurant");
const Dish = require("../models/Dish");
const Cart = require("../models/Cart");
const User = require("../models/User");
const OrderConfirmation = require("../models/OrderConfirmation");
const GenieOrder = require("../models/GenieOrder");

function createMcpServer(userId) {
  if (!userId) {
    throw new Error("Authenticated user is required");
  }

  const server = new McpServer({
    name: "twiggy-genie",
    version: "1.0.0"
  });

  // =====================================
  // COMMON HELPERS
  // =====================================

  const normalize = value =>
    String(value || "").trim().toLowerCase();

  function toolResponse(data, isError = false) {
    return {
      content: [{
        type: "text",
        text: typeof data === "string"
          ? data
          : JSON.stringify(data)
      }],
      ...(isError ? { isError: true } : {})
    };
  }

  async function getCurrentUser() {
    const user = await User.findById(userId);

    if (!user) {
      throw new Error("User not found.");
    }

    return user;
  }

  function getUserBudget(user) {
    const budget = Number(user.profile?.budget);

    return Number.isFinite(budget) && budget >= 0
      ? budget
      : 500;
  }

  // =====================================
  // ALLERGEN NORMALIZATION
  // =====================================

  const allergenAliases = {
    milk: ["milk", "dairy", "lactose", "butter", "cheese"],
    dairy: ["milk", "dairy", "lactose", "butter", "cheese"],
    peanut: ["peanut", "peanuts", "groundnut", "groundnuts"],
    peanuts: ["peanut", "peanuts", "groundnut", "groundnuts"],
    groundnut: ["peanut", "peanuts", "groundnut", "groundnuts"],
    groundnuts: ["peanut", "peanuts", "groundnut", "groundnuts"],
    gluten: ["gluten", "wheat", "barley", "rye"],
    wheat: ["gluten", "wheat"],
    soy: ["soy", "soya", "soybean"],
    soya: ["soy", "soya", "soybean"],
    egg: ["egg", "eggs"],
    eggs: ["egg", "eggs"],
    shellfish: ["shellfish", "prawn", "shrimp", "crab", "lobster"],
    tree_nut: ["tree_nut", "almond", "cashew", "walnut", "pistachio"],
    almond: ["tree_nut", "almond"],
    cashew: ["tree_nut", "cashew"],
    walnut: ["tree_nut", "walnut"]
  };

  function normalizeAllergen(value) {
    return normalize(value).replace(/[\s-]+/g, "_");
  }

  function expandAllergens(allergens) {
    const result = new Set();

    for (const allergen of allergens || []) {
      const normalized = normalizeAllergen(allergen);

      if (!normalized) continue;

      result.add(normalized);

      const aliases = allergenAliases[normalized] || [];

      aliases.forEach(alias => {
        result.add(normalizeAllergen(alias));
      });
    }

    return result;
  }

  function hasAllergenOverlap(first, second) {
    const firstSet = expandAllergens(first);
    const secondSet = expandAllergens(second);

    for (const allergen of firstSet) {
      if (secondSet.has(allergen)) {
        return true;
      }
    }

    return false;
  }

  // =====================================
  // DIET AND ALLERGEN VALIDATION
  // =====================================

  function validateDishForUser(dish, user) {
    const diet = normalize(user.profile?.diet || "veg");

    if (diet === "veg" && dish.veg_type !== "veg") {
      return "This dish does not match your vegetarian diet.";
    }

    if (
      diet === "jain" &&
      (
        dish.veg_type !== "veg" ||
        dish.jain_friendly !== true
      )
    ) {
      return "This dish is not marked as Jain-friendly.";
    }

    if (
      diet === "eggetarian" &&
      dish.veg_type === "nonveg"
    ) {
      return "Non-vegetarian dishes are not allowed in your diet.";
    }

    const userAllergens = user.profile?.allergens || [];

    if (userAllergens.length > 0) {
      if (!Array.isArray(dish.allergens)) {
        return "Allergen information is unavailable for this dish. It cannot be verified safely.";
      }

      if (hasAllergenOverlap(userAllergens, dish.allergens)) {
        return "This dish may contain an allergen from your profile.";
      }
    }

    return null;
  }

  // =====================================
  // CART VALIDATION
  // =====================================

  async function getValidatedCart(user, cart) {
    if (!cart || !cart.items || cart.items.length === 0) {
      throw new Error("Your cart is empty.");
    }

    const restaurantIds = [
      ...new Set(cart.items.map(item => item.restaurantId))
    ];

    if (restaurantIds.length !== 1) {
      throw new Error(
        "Cart must contain items from one restaurant only."
      );
    }

    const restaurantId = restaurantIds[0];

    const restaurant = await Restaurant.findOne({
      id: restaurantId
    });

    if (!restaurant || restaurant.is_open !== true) {
      throw new Error("Restaurant is closed or unavailable.");
    }

    const verifiedItems = [];
    let totalAmount = 0;

    for (const item of cart.items) {
      const quantity = Number(item.quantity);

      if (
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 50
      ) {
        throw new Error("Invalid dish quantity.");
      }

      const dish = await Dish.findOne({
        id: item.dishId,
        restaurant_id: restaurantId
      });

      if (!dish) {
        throw new Error(`Dish ${item.dishId} is unavailable.`);
      }

      const validationError = validateDishForUser(dish, user);

      if (validationError) {
        throw new Error(`${dish.name}: ${validationError}`);
      }

      if (Number(item.price) !== Number(dish.price)) {
        throw new Error(
          `Price changed for ${dish.name}. Please update your cart.`
        );
      }

      verifiedItems.push({
        dishId: dish.id,
        restaurantId,
        name: dish.name,
        price: Number(dish.price),
        quantity
      });

      totalAmount += Number(dish.price) * quantity;
    }

    const budget = getUserBudget(user);

    if (totalAmount > budget) {
      throw new Error(
        `Your cart total is ₹${totalAmount}, which exceeds your profile budget of ₹${budget}. Please adjust your cart.`
      );
    }

    return {
      restaurant,
      restaurantId,
      items: verifiedItems,
      totalAmount,
      budget
    };
  }

  // =====================================
  // CONFIRMATION HELPERS
  // =====================================

  function normalizeItems(items) {
    return items
      .map(item => ({
        dishId: item.dishId,
        restaurantId: item.restaurantId,
        name: item.name,
        price: Number(item.price),
        quantity: Number(item.quantity)
      }))
      .sort((a, b) => a.dishId.localeCompare(b.dishId));
  }

  function cartMatchesConfirmation(cart, confirmation) {
    if (!cart || cart.items.length !== confirmation.items.length) {
      return false;
    }

    return (
      JSON.stringify(normalizeItems(cart.items)) ===
      JSON.stringify(normalizeItems(confirmation.items))
    );
  }

  // =====================================
  // TOOL 1: SEARCH RESTAURANTS
  // =====================================

  server.registerTool(
    "search_restaurants",
    {
      title: "Search Restaurants",
      description:
        "Search open restaurants by city, cuisine and minimum rating. Uses the user's saved city when city is omitted.",
      inputSchema: {
        city: z.string().optional(),
        cuisine: z.string().optional(),
        minRating: z.number().min(0).max(5).optional()
      }
    },
    async ({ city, cuisine, minRating }) => {
      try {
        const user = await getCurrentUser();

        const searchCity =
          city?.trim() || user.profile?.city?.trim();

        const filter = {
          is_open: true
        };

        if (searchCity) {
          filter.city = new RegExp(searchCity, "i");
        }

        if (cuisine) {
          filter.cuisine = new RegExp(cuisine, "i");
        }

        if (minRating !== undefined) {
          filter.rating = {
            $gte: minRating
          };
        }

        const restaurants = await Restaurant.find(filter)
          .limit(30)
          .lean();

        return toolResponse({
          message: restaurants.length
            ? "Restaurants found."
            : "No matching open restaurants found.",
          city: searchCity || null,
          total: restaurants.length,
          restaurants
        });

      } catch (error) {
        return toolResponse(error.message, true);
      }
    }
  );

  // =====================================
  // TOOL 2: GET MENU WITH ALLERGEN FILTER
  // =====================================

  server.registerTool(
    "get_menu",
    {
      title: "Get Restaurant Menu",
      description:
        "Get menu dishes matching the user's saved diet, profile allergens and explicitly excluded allergens.",
      inputSchema: {
        restaurantId: z.string().min(1),
        vegType: z.enum(["veg", "egg", "nonveg"]).optional(),
        jainFriendly: z.boolean().optional(),
        maxPrice: z.number().min(0).optional(),
        excludeAllergens: z.array(z.string()).optional()
      }
    },
    async ({
      restaurantId,
      vegType,
      jainFriendly,
      maxPrice,
      excludeAllergens = []
    }) => {
      try {
        const user = await getCurrentUser();

        const restaurant = await Restaurant.findOne({
          id: restaurantId
        }).lean();

        if (!restaurant) {
          return toolResponse("Restaurant not found.", true);
        }

        const filter = {
          restaurant_id: restaurantId
        };

        if (vegType) {
          filter.veg_type = vegType;
        }

        if (jainFriendly !== undefined) {
          filter.jain_friendly = jainFriendly;
        }

        if (maxPrice !== undefined) {
          filter.price = {
            $lte: maxPrice
          };
        }

        const dishes = await Dish.find(filter)
          .limit(100)
          .lean();

        let safeDishes = dishes.filter(dish => {
          return validateDishForUser(dish, user) === null;
        });

        const requestedExclusions = excludeAllergens
          .map(normalizeAllergen)
          .filter(Boolean);

        if (requestedExclusions.length > 0) {
          safeDishes = safeDishes.filter(dish => {
            if (!Array.isArray(dish.allergens)) {
              return false;
            }

            return !hasAllergenOverlap(
              requestedExclusions,
              dish.allergens
            );
          });
        }

        return toolResponse({
          message: "Menu fetched successfully.",
          restaurant: restaurant.name,
          restaurantId,
          total: safeDishes.length,
          excludedAllergens: requestedExclusions,
          dishes: safeDishes,
          note:
            "Filtering uses the allergen information stored in the dataset. It does not guarantee that real food is free from an allergen."
        });

      } catch (error) {
        return toolResponse(error.message, true);
      }
    }
  );

  // =====================================
  // TOOL 3: ADD TO CART
  // =====================================

  server.registerTool(
    "add_to_cart",
    {
      title: "Add Dish to Cart",
      description:
        "Add a dish only after validating diet, allergens, restaurant and profile budget.",
      inputSchema: {
        dishId: z.string().min(1),
        quantity: z.number().int().min(1).max(50).default(1)
      }
    },
    async ({ dishId, quantity }) => {
      try {
        const user = await getCurrentUser();

        const dish = await Dish.findOne({
          id: dishId
        });

        if (!dish) {
          throw new Error("Dish not found.");
        }

        const restaurant = await Restaurant.findOne({
          id: dish.restaurant_id
        });

        if (!restaurant || restaurant.is_open !== true) {
          throw new Error("Restaurant is closed or unavailable.");
        }

        const validationError = validateDishForUser(dish, user);

        if (validationError) {
          throw new Error(validationError);
        }

        let cart = await Cart.findOne({ userId });

        if (!cart) {
          cart = new Cart({
            userId,
            items: [],
            totalAmount: 0
          });
        }

        if (
          cart.items.length > 0 &&
          cart.items[0].restaurantId !== restaurant.id
        ) {
          throw new Error(
            "Clear your cart before adding dishes from another restaurant."
          );
        }

        const existingItem = cart.items.find(
          item => item.dishId === dish.id
        );

        const newQuantity = existingItem
          ? existingItem.quantity + quantity
          : quantity;

        if (newQuantity > 50) {
          throw new Error("Maximum quantity allowed is 50.");
        }

        const newTotal =
          Number(cart.totalAmount || 0) +
          Number(dish.price) * quantity;

        const budget = getUserBudget(user);

        if (newTotal > budget) {
          throw new Error(
            `Adding this dish would make your cart total ₹${newTotal}, exceeding your profile budget of ₹${budget}.`
          );
        }

        if (existingItem) {
          existingItem.quantity = newQuantity;
          existingItem.price = dish.price;
          existingItem.name = dish.name;
        } else {
          cart.items.push({
            dishId: dish.id,
            restaurantId: restaurant.id,
            name: dish.name,
            price: dish.price,
            quantity
          });
        }

        cart.totalAmount = cart.items.reduce(
          (total, item) =>
            total + Number(item.price) * Number(item.quantity),
          0
        );

        await cart.save();

        return toolResponse({
          message: "Dish added successfully.",
          items: cart.items,
          totalAmount: cart.totalAmount,
          budget,
          remainingBudget: budget - cart.totalAmount
        });

      } catch (error) {
        return toolResponse(error.message, true);
      }
    }
  );

  // =====================================
  // TOOL 4: VIEW CART
  // =====================================

  server.registerTool(
    "view_cart",
    {
      title: "View Cart",
      description:
        "View the logged-in user's cart and total amount.",
      inputSchema: {}
    },
    async () => {
      try {
        const user = await getCurrentUser();

        const cart = await Cart.findOne({ userId }).lean();

        if (!cart || !cart.items || cart.items.length === 0) {
          return toolResponse({
            message: "Your cart is empty.",
            items: [],
            totalAmount: 0,
            budget: getUserBudget(user)
          });
        }

        return toolResponse({
          message: "Cart fetched successfully.",
          items: cart.items,
          totalAmount: cart.totalAmount,
          budget: getUserBudget(user),
          remainingBudget:
            getUserBudget(user) - Number(cart.totalAmount || 0)
        });

      } catch (error) {
        return toolResponse(error.message, true);
      }
    }
  );

  // =====================================
  // TOOL 4.1: GET CART SUMMARY
  // =====================================

  server.registerTool(
    "get_cart_summary",
    {
      title: "Get Cart Summary",
      description:
        "Get a summary of the authenticated user's test cart, including unique dish count, total quantity, subtotal and remaining budget.",
      inputSchema: {}
    },
    async () => {
      try {
        const user = await getCurrentUser();

        const cart = await Cart.findOne({ userId }).lean();

        const budget = getUserBudget(user);

        if (!cart || !cart.items || cart.items.length === 0) {
          return toolResponse({
            message: "Your cart is empty.",
            uniqueDishes: 0,
            totalQuantity: 0,
            subtotal: 0,
            budget,
            remainingBudget: budget
          });
        }

        const uniqueDishes = cart.items.length;

        const totalQuantity = cart.items.reduce(
          (total, item) =>
            total + Number(item.quantity || 0),
          0
        );

        const subtotal = cart.items.reduce(
          (total, item) =>
            total +
            Number(item.price || 0) *
            Number(item.quantity || 0),
          0
        );

        return toolResponse({
          message: "Cart summary fetched successfully.",
          uniqueDishes,
          totalQuantity,
          subtotal,
          budget,
          remainingBudget: budget - subtotal,
          items: cart.items
        });

      } catch (error) {
        return toolResponse(error.message, true);
      }
    }
  );

  // =====================================
  // TOOL 4.2: CLEAR CART
  // =====================================

  server.registerTool(
    "clear_cart",
    {
      title: "Clear Cart",
      description:
        "Clear all items from the authenticated user's test cart.",
      inputSchema: {}
    },
    async () => {
      try {
        const cart = await Cart.findOne({ userId });

        if (!cart) {
          return toolResponse({
            message: "Your cart is already empty.",
            items: [],
            totalAmount: 0
          });
        }

        cart.items = [];
        cart.totalAmount = 0;

        await cart.save();

        return toolResponse({
          message: "Test cart cleared successfully.",
          items: [],
          totalAmount: 0
        });

      } catch (error) {
        return toolResponse(error.message, true);
      }
    }
  );

  // =====================================
  // TOOL 4.3: REMOVE ITEM FROM CART
  // =====================================

  server.registerTool(
    "remove_item_from_cart",
    {
      title: "Remove Item From Cart",
      description:
        "Remove a specific dish from the authenticated user's test cart using its dish ID. Recalculates the cart total.",
      inputSchema: {
        dishId: z.string().min(1)
      }
    },
    async ({ dishId }) => {
      try {
        const cart = await Cart.findOne({ userId });

        if (!cart || !cart.items || cart.items.length === 0) {
          throw new Error("Your cart is empty.");
        }

        const itemIndex = cart.items.findIndex(
          item => item.dishId === dishId
        );

        if (itemIndex === -1) {
          throw new Error(
            `Dish ${dishId} was not found in your cart.`
          );
        }

        const removedItem = cart.items[itemIndex];

        cart.items.splice(itemIndex, 1);

        cart.totalAmount = cart.items.reduce(
          (total, item) =>
            total + Number(item.price) * Number(item.quantity),
          0
        );

        await cart.save();

        return toolResponse({
          message: `${removedItem.name} removed from your test cart successfully.`,
          removedItem,
          items: cart.items,
          totalAmount: cart.totalAmount
        });

      } catch (error) {
        return toolResponse(error.message, true);
      }
    }
  );

  // =====================================
  // TOOL 4.4: UPDATE CART QUANTITY
  // =====================================

  server.registerTool(
    "update_cart_quantity",
    {
      title: "Update Cart Quantity",
      description:
        "Update the quantity of a specific dish in the authenticated user's test cart. Recalculates the total and checks the user's budget.",
      inputSchema: {
        dishId: z.string().min(1),
        quantity: z.number().int().min(1).max(50)
      }
    },
    async ({ dishId, quantity }) => {
      try {
        const user = await getCurrentUser();

        const cart = await Cart.findOne({ userId });

        if (!cart || !cart.items || cart.items.length === 0) {
          throw new Error("Your cart is empty.");
        }

        const item = cart.items.find(
          item => item.dishId === dishId
        );

        if (!item) {
          throw new Error(
            `Dish ${dishId} was not found in your cart.`
          );
        }

        if (
          !Number.isInteger(quantity) ||
          quantity < 1 ||
          quantity > 50
        ) {
          throw new Error(
            "Quantity must be between 1 and 50."
          );
        }

        const updatedTotal = cart.items.reduce(
          (total, cartItem) => {
            const itemQuantity =
              cartItem.dishId === dishId
                ? quantity
                : Number(cartItem.quantity);

            return total +
              Number(cartItem.price) * itemQuantity;
          },
          0
        );

        const budget = getUserBudget(user);

        if (updatedTotal > budget) {
          throw new Error(
            `Updated cart total ₹${updatedTotal} exceeds your profile budget of ₹${budget}.`
          );
        }

        item.quantity = quantity;
        cart.totalAmount = updatedTotal;

        await cart.save();

        return toolResponse({
          message:
            `${item.name} quantity updated successfully.`,
          updatedItem: item,
          items: cart.items,
          totalAmount: cart.totalAmount,
          budget,
          remainingBudget: budget - cart.totalAmount
        });

      } catch (error) {
        return toolResponse(error.message, true);
      }
    }
  );

  // =====================================
  // TOOL 5: PREVIEW ORDER
  // =====================================

  server.registerTool(
    "preview_order",
    {
      title: "Preview Order",
      description:
        "Generate an order preview only. This tool never places an actual order.",
      inputSchema: {
        highValueConfirmed: z.boolean().optional()
      }
    },
    async ({ highValueConfirmed }) => {
      try {
        const user = await getCurrentUser();

        const deliveryAddress = user.profile?.address?.trim();

        if (!deliveryAddress) {
          throw new Error(
            "Please add your delivery address to your profile."
          );
        }

        const cart = await Cart.findOne({ userId });

        const orderData = await getValidatedCart(user, cart);

        if (
          orderData.totalAmount > 2000 &&
          highValueConfirmed !== true
        ) {
          return toolResponse({
            message:
              "The preview total is above ₹2000. Additional confirmation would be required in a live ordering environment. No order has been placed.",
            requiresExtraConfirmation: true,
            totalAmount: orderData.totalAmount
          });
        }

        const confirmationId = crypto.randomUUID();

        const expiresAt = new Date(
          Date.now() + 10 * 60 * 1000
        );

        await OrderConfirmation.create({
          userId,
          confirmationId,
          restaurantId: orderData.restaurantId,
          deliveryAddress,
          items: orderData.items,
          totalAmount: orderData.totalAmount,
          expiresAt,
          used: false
        });

        return toolResponse({
          message:
            "Order preview generated. No order has been placed.",
          restaurant: orderData.restaurant.name,
          restaurantId: orderData.restaurantId,
          items: orderData.items,
          deliveryAddress,
          totalAmount: orderData.totalAmount,
          budget: orderData.budget,
          confirmationId,
          expiresAt,
          nextStep:
            "This is a test preview only. No live order can be placed."
        });

      } catch (error) {
        return toolResponse(error.message, true);
      }
    }
  );

  // =====================================
  // TOOL 6: PLACE ORDER - DISABLED
  // =====================================

  server.registerTool(
    "place_order",
    {
      title: "Place Order",
      description:
        "Disabled in the current testing environment. Does not create or submit an order.",
      inputSchema: {
        confirmationId: z.string().min(1),
        explicitApproval: z.literal(true)
      }
    },
    async () => {
      return toolResponse({
        message:
          "Order placement is disabled in this test environment. No order was placed."
      }, true);
    }
  );

  // =====================================
  // TOOL 7: TRACK ORDER
  // =====================================

  server.registerTool(
    "track_order",
    {
      title: "Track Order",
      description:
        "Read-only tracking for an order belonging to the logged-in user.",
      inputSchema: {
        orderId: z.string().regex(/^[a-fA-F0-9]{24}$/)
      }
    },
    async ({ orderId }) => {
      try {
        const order = await GenieOrder.findOne({
          _id: orderId,
          userId
        }).lean();

        if (!order) {
          throw new Error("Order not found.");
        }

        return toolResponse({
          message: "Order found.",
          orderId: order._id,
          status: order.status,
          items: order.items,
          totalAmount: order.totalAmount,
          deliveryAddress: order.deliveryAddress
        });

      } catch (error) {
        return toolResponse(error.message, true);
      }
    }
  );

  // =====================================
  // TOOL 8: CANCEL ORDER - DISABLED
  // =====================================

  server.registerTool(
    "cancel_order",
    {
      title: "Cancel Order",
      description:
        "Disabled in the current testing environment. Does not modify any order.",
      inputSchema: {
        orderId: z.string().regex(/^[a-fA-F0-9]{24}$/)
      }
    },
    async () => {
      return toolResponse({
        message:
          "Order cancellation is disabled in this test environment. No order was changed."
      }, true);
    }
  );

  return server;
}

module.exports = createMcpServer;
