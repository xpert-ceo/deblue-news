import { Routes, Route, useLocation } from "react-router-dom";
import { useEffect } from "react";
import Header from "./components/Header";
import Footer from "./components/Footer";
import Home from "./pages/Home";
import Article from "./pages/Article";
import Category from "./pages/Category";
import SearchPage from "./pages/SearchPage";
import Admin from "./pages/Admin";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import Info from "./pages/Info";

function ScrollTop(){const {pathname}=useLocation();useEffect(()=>window.scrollTo(0,0),[pathname]);return null}
export default function App(){return <><ScrollTop/><Header/><main><Routes>
  <Route path="/" element={<Home/>}/><Route path="/news/:slug" element={<Article/>}/>
  <Route path="/category/:category" element={<Category/>}/><Route path="/search" element={<SearchPage/>}/><Route path="/about" element={<Info slug="about"/>}/><Route path="/contact" element={<Info slug="contact"/>}/><Route path="/editorial-policy" element={<Info slug="editorial-policy"/>}/><Route path="/corrections-policy" element={<Info slug="corrections-policy"/>}/><Route path="/privacy" element={<Info slug="privacy"/>}/>
  <Route path="/admin" element={<Admin/>}/><Route path="/admin/login" element={<Login/>}/>
  <Route path="*" element={<NotFound/>}/>
</Routes></main><Footer/></>}
