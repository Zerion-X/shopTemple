import { createBrowserRouter } from "react-router-dom";
import HomePage from "./pages/HomePage";
import ErrorPage from "./pages/ErrorPage";
import MainLayout from "./pages/MainLayout";
import CartPage from "./pages/CartPage";
import LoginPage from "./pages/LoginPage";
import WishlistPage from "./pages/WhishlistPage";
import OrdersPage from "./pages/OrdersPage";
import RegisterPage from "./pages/RegisterPage";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminPage from "./pages/AdminPage";
import CustomerPage from "./pages/CustomerPage";
import CategoryManagementPage from "./pages/CategoryManagementPage";
import ProductManagementPage from "./pages/ProductManagementPage";
import AdminLayout from "./pages/AdminLayout";
import OrderManagementPage from "./pages/OrderManagementPage";
import UserManagementPage from "./pages/UserManagementPage";
import BrandManagementPage from "./pages/BrandManagementPage";
import SingleProductPage from "./pages/SingleProductPage";
import AllProducts from "./components/products/AllProducts";
import BrandProducts from "./components/products/BrandProducts";
import CategoryProducts from "./components/products/CategoryProducts";
import OrderDetailsPage from "./pages/OrderDetailsPage";
import PaymentResultPage from "./pages/PaymentResultPage";

const router = createBrowserRouter([
  {
    path: "/",
    element: <MainLayout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <HomePage /> },

      {
        element: <ProtectedRoute />,
        children: [
          { path: "profile", element: <CustomerPage /> },
          { path: "cart", element: <CartPage /> },
          { path: "wishlist", element: <WishlistPage /> },
          { path: "orders", element: <OrdersPage /> },
          { path: "orders/:id", element: <OrderDetailsPage /> },
          { path: "payment/result", element: <PaymentResultPage /> },
          { path: "/products", element: <AllProducts /> },
          { path: "/products/:id", element: <SingleProductPage /> },
          { path: "/products/brand/:brand_id", element: <BrandProducts /> },
          {
            path: "/products/category/:category_id",
            element: <CategoryProducts />,
          },
        ],
      },
    ],
  },

  { path: "login", element: <LoginPage /> },
  { path: "register", element: <RegisterPage /> },

  {
    path: "admin/",
    element: <AdminLayout />,
    errorElement: <ErrorPage />,
    children: [
      {
        element: <ProtectedRoute />,
        children: [
          { index: true, element: <AdminPage /> },
          { path: "users", element: <UserManagementPage /> },
          { path: "categories", element: <CategoryManagementPage /> },
          { path: "products", element: <ProductManagementPage /> },
          { path: "orders", element: <OrderManagementPage /> },
          { path: "brands", element: <BrandManagementPage /> },
        ],
      },
    ],
  },
]);

export default router;
