import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, ShoppingBag, Plus, Minus, X } from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import ProductDetail from './ProductDetail';
import CustomerAccount from './CustomerAccount';
import LiveChat from './LiveChat';
import { UserRound } from 'lucide-react';
import SEO from './SEO';
import customizedLogo from '../IMG-20261227-WA8524.jpg';

const fallback = [];
const money = n => `Rs. ${Number(n).toLocaleString('en-PK')}`;
const productCover = p => (Array.isArray(p.image_urls)&&p.image_urls[0]) || p.image_url || null;
const salePrice = p => p.special_price!=null&&Number(p.special_price)>0&&Number(p.special_price)<Number(p.price)?Number(p.special_price):Number(p.price);

export default function CategoryPage({category}) {
  const [products,setProducts] = useState([]);
  const [cart,setCart] = useState([]);
  const [authSession,setAuthSession]=useState(null);
  const [accountOpen,setAccountOpen]=useState(false);
  useEffect(()=>{
    if(!supabase)return;
    supabase.auth.getSession().then(({data})=>setAuthSession(data.session));
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>setAuthSession(session));
    return ()=>subscription.unsubscribe();
  },[]);
  const [loading,setLoading] = useState(true);
  const [checkout,setCheckout] = useState(false);
  const [saving,setSaving] = useState(false);
  const [notice,setNotice] = useState('');
  const [completedOrder,setCompletedOrder] = useState(null);
  const [paymentSettings,setPaymentSettings] = useState(null);
  const [proofFile,setProofFile] = useState(null);
  const [paymentReference,setPaymentReference] = useState('');
  const [selectedProduct,setSelectedProduct] = useState(null);
  const [customer,setCustomer] = useState({name:'',phone:'',email:'',city:'',address:'',payment:'cod',note:''});
  useEffect(()=>{
    if(authSession?.user)setCustomer(old=>({...old,name:old.name||authSession.user.user_metadata?.full_name||'',email:old.email||authSession.user.email||''}));
  },[authSession?.user?.id]);
  const startCheckout=()=>{
    if(!authSession?.user){setAccountOpen(true);setNotice('Please sign in or create an account before checkout.');return;}
    if(!cart.length)return;
    setCheckout(true);
  };
  useEffect(() => {
    let live=true;
    async function load(){
      if(isSupabaseConfigured && supabase){
        let request=supabase.from('products').select('*').eq('is_active',true).order('created_at',{ascending:false});
        if(category.slug!=='shop') request=request.eq('category',category.name);
        const {data,error}=await request;
        if(!error && live) setProducts(data||[]);
        else if(live) setProducts([]);
      } else if(live) setProducts([]);
      if(live) setLoading(false);
    }
    load(); return ()=>{live=false;};
  },[category.name]);
  const total=useMemo(()=>cart.reduce((s,p)=>s+Number(p.price),0),[cart]);
  const deliveryFee=customer.city.trim().toLowerCase().includes('karachi')?300:500;
  const grandTotal=total+deliveryFee;
  const add=p=>setCart(old=>[...old,{...p,price:(p.selected_size||p.selected_color)?Number(p.price):salePrice(p)}]);
  const removeCartItem=index=>setCart(old=>old.filter((_,i)=>i!==index));
  const placeOrder=async e=>{
    e.preventDefault();
    if(!supabase||!authSession?.user){setNotice('Please sign in before placing an order.');return;}
    if(customer.payment==='sadapay'&&!proofFile){setNotice('Please upload your SadaPay transfer receipt.');return;}
    if(customer.payment==='sadapay'&&proofFile&&(proofFile.size>5*1024*1024||!['image/jpeg','image/png','image/webp','application/pdf'].includes(proofFile.type))){setNotice('Receipt must be JPG, PNG, WEBP or PDF and no larger than 5 MB.');return;}
    if(customer.payment==='sadapay'&&!paymentReference.trim()){setNotice('Please enter your SadaPay transaction reference.');return;}
    if(customer.payment==='sadapay'&&!paymentSettings?.sadapay_enabled){setNotice('SadaPay details are not configured yet.');return;}
    setSaving(true);
    const items=cart.map(p=>({id:p.id,name:p.name,price:Number(p.price),quantity:1,size:p.selected_size||null,color:p.selected_color||null}));
    const method=customer.payment;
    const {data:order,error}=await supabase.from('orders').insert({
      user_id:authSession.user.id,customer_name:customer.name.trim(),phone:customer.phone.trim(),email:customer.email.trim()||authSession.user.email||null,city:customer.city.trim(),
      delivery_address:customer.address.trim(),customer_note:customer.note.trim()||null,items,
      subtotal:total,delivery_fee:deliveryFee,total:grandTotal,payment_method:method,payment_status:method==='cod'?'Unpaid':method==='sadapay'?'Unpaid':'Unpaid'
    }).select('id,order_number,created_at').single();
    if(error){setSaving(false);setNotice('Order save nahi hua. '+error.message);return;}
    if(method==='sadapay'){
      const ext=(proofFile.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'');
      const path=`${authSession.user.id}/${order.id}/receipt.${ext}`;
      const {error:uploadError}=await supabase.storage.from('payment-receipts').upload(path,proofFile,{contentType:proofFile.type,upsert:false});
      if(uploadError){setSaving(false);setNotice('Order ban gaya, lekin receipt upload nahi hui. Account page se dobara rabta karein.');return;}
      const {error:proofError}=await supabase.rpc('submit_sadapay_proof',{p_order_id:order.id,p_receipt_path:path,p_reference:paymentReference.trim()});
      if(proofError){setSaving(false);setNotice('Receipt upload hui lekin submit nahi hui. Admin se rabta karein.');return;}
    }
    if(method==='safepay'){
      const {data:payment,error:paymentError}=await supabase.functions.invoke('safepay-create-checkout',{body:{order_id:order.id}});
      if(paymentError||!payment?.checkout_url){setSaving(false);setNotice(payment?.error||paymentError?.message||'Safepay session start nahi ho saka.');return;}
      window.location.assign(payment.checkout_url);
      return;
    }
    setSaving(false);
    setCompletedOrder({order_number:order.order_number,created_at:order.created_at,customer:{...customer},items:cart.map(p=>({...p,quantity:1})),subtotal:total,delivery_fee:deliveryFee,total:grandTotal,payment_method:method});
    setCart([]);setCheckout(false);
    setNotice(method==='sadapay'?'Order received. SadaPay payment verification is pending.':`Order ${order.order_number} saved successfully.`);
  };
  return <><SEO path={category.slug === 'shop' ? '/shop' : `/${category.slug}`} /><div className="site-shell category-page">
    <div className="announcement">PERSONALIZED WITH LOVE · DELIVERY ACROSS PAKISTAN</div>
    <header className="header"><a className="brand" href="/" aria-label="RDDS Customized home"><img className="brand-logo" src={customizedLogo} alt="RDDS Customized"/></a><nav className="nav category-nav"><a href="/">Home</a><a href="/design-your-own">Design Your Own</a></nav><div className="category-header-actions"><button type="button" className="category-account-button" onClick={()=>setAccountOpen(true)} aria-label="Customer account"><UserRound/></button><a className="cart-button category-cart" href="#category-products"><ShoppingBag/> <span>{cart.length}</span></a></div></header>
    <main>
      {selectedProduct ? <ProductDetail product={selectedProduct} onBack={()=>setSelectedProduct(null)} cart={cart} onAdd={add} onRemove={removeCartItem} total={total} money={money} onCheckout={startCheckout}/> : <>
      <section className="category-hero">{category.slug !== 'shop' && <a href="/"><ArrowLeft size={15}/> Back to all products</a>}<p className="eyebrow">EXPLORE OUR COLLECTION</p><div className="category-hero-icon">{category.icon}</div><h1>{category.name}</h1><p>{category.sub}. Discover thoughtful designs made around your ideas.</p></section>
      <section className="section" id="category-products"><div className="section-heading"><div><p className="eyebrow">MADE TO BE YOURS</p><h2>Explore <span>{category.name}</span></h2></div><span className="muted">{products.length} products</span></div>
        {loading?<p className="empty-cart">Loading collection…</p>:products.length===0?<p className="empty-cart">New products are coming soon. Contact us to request a custom design.</p>:<div className="product-grid">{products.map(p=><article className="product-card category-product-card" key={p.id} onClick={()=>setSelectedProduct(p)}><div className="product-visual category-product-image">{productCover(p)?<img src={productCover(p)} alt={p.name}/>:<span className="product-art">✧</span>}<small>{p.tag||'Made to order'}</small><button className="quick-add" onClick={e=>{e.stopPropagation();(p.size_options||[]).length||(p.color_options||[]).length?setSelectedProduct(p):add(p);}} aria-label="Add to cart"><Plus size={18}/></button></div><div className="product-info"><div><h3>{p.name}</h3><p>{p.special_price!=null&&Number(p.special_price)>0&&Number(p.special_price)<Number(p.price)?<><s style={{opacity:.55,marginRight:8}}>{money(p.price)}</s><b>{money(p.special_price)}</b><small style={{display:'block',color:'#d45b78',fontWeight:700}}>{Math.round((1-Number(p.special_price)/Number(p.price))*100)}% OFF</small></>:money(p.price)}</p>{p.description&&<small>{p.description}</small>}</div><button className="add-button" onClick={e=>{e.stopPropagation();setSelectedProduct(p);}}>View details <Plus size={14}/></button></div></article>)}</div>}
      </section>
      {cart.length>0&&<section className="category-checkout section"><div className="dialog-head"><h2>Your cart · {cart.length} item(s)</h2><strong>{money(total)}</strong></div><div className="category-cart-items">{cart.map((p,i)=><div key={i}><span>{p.name}{(p.selected_size||p.selected_color)&&<small className='cart-variant-label'>{[p.selected_size,p.selected_color].filter(Boolean).join(' · ')}</small>}</span><b>{money(p.price)}</b><button onClick={()=>setCart(old=>old.filter((_,n)=>n!==i))}><Minus size={14}/></button></div>)}</div><button className="btn btn-gold" onClick={startCheckout}>Continue to checkout <ArrowUpRight size={16}/></button></section>}
      <section className="trust-strip"><div><b>Delivery Across Pakistan</b><small>Carefully packed, delivered to you</small></div><div><b>Made With Care</b><small>Quality you can feel</small></div><div><b>Personal Support</b><small>We help bring your idea to life</small></div></section>
      </>}
    </main>
    <footer id="contact"><div className="footer-main"><a className="brand" href="/" aria-label="RDDS Customized home"><img className="brand-logo" src={customizedLogo} alt="RDDS Customized"/></a><p>Little details. Big feelings.<br/>Made personal, just for you.</p><div className="footer-links"><a href="/">Home</a><a href="/design-your-own">Design Your Own</a><a href="/about">About</a><a href="/contact">Contact</a></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} RDDS Customized. All rights reserved.</span></div></footer>
    {notice&&<div className="toast" onClick={()=>setNotice('')}>{notice}</div>}
    <CustomerAccount open={accountOpen} onClose={()=>setAccountOpen(false)} onSessionChange={setAuthSession}/>

    {completedOrder&&<div className="modal-backdrop receipt-overlay"><section className="custom-modal receipt-modal"><div className="receipt-brand"><span>✦</span><div><b>RDDS CUSTOMIZED</b><small>ORDER RECEIPT</small></div></div><div className="receipt-success">✓ Order placed successfully</div><div className="receipt-meta"><div><small>Order number</small><b>{completedOrder.order_number}</b></div><div><small>Date</small><b>{new Date(completedOrder.created_at).toLocaleString('en-PK')}</b></div></div><h3>Customer details</h3><p>{completedOrder.customer.name}<br/>{completedOrder.customer.phone}<br/>{completedOrder.customer.city}<br/>{completedOrder.customer.address}</p><h3>Order items</h3><div className="receipt-items">{completedOrder.items.map((item,i)=><div key={i}><span>{item.name} × {item.quantity}{(item.selected_size||item.selected_color)&&<small>{[item.selected_size,item.selected_color].filter(Boolean).join(' · ')}</small>}</span><b>{money(item.price*item.quantity)}</b></div>)}</div><div className="receipt-totals"><div><span>Subtotal</span><b>{money(completedOrder.subtotal)}</b></div><div><span>Delivery</span><b>{money(completedOrder.delivery_fee)}</b></div><div className="receipt-grand"><span>Total</span><b>{money(completedOrder.total)}</b></div></div><div className="receipt-payment">Payment: {completedOrder.payment_method==='cod'?'Cash on Delivery':completedOrder.payment_method==='sadapay'?'SadaPay Direct Transfer':'Safepay'} · Payment status: {completedOrder.payment_method==='cod'?'Unpaid':'Awaiting verification'}</div>{completedOrder.customer.note&&<p>Note: {completedOrder.customer.note}</p>}<div className="receipt-actions"><button className="btn btn-blue" onClick={()=>window.print()}>Print receipt</button><button className="btn btn-gold" onClick={()=>setCompletedOrder(null)}>Continue shopping</button></div><small className="receipt-thanks">Thank you for shopping with RDDS Customized.</small></section></div>}
    {checkout&&<div className="modal-backdrop" onClick={()=>!saving&&setCheckout(false)}><form className="custom-modal checkout-modal" onSubmit={placeOrder} onClick={e=>e.stopPropagation()}><div className="dialog-head"><div><p className="eyebrow">SECURE CHECKOUT</p><h2>Delivery & payment</h2></div><button type="button" onClick={()=>setCheckout(false)}><X/></button></div><div className="checkout-summary"><span>{cart.length} item(s) · Subtotal {money(total)} · Delivery {money(deliveryFee)}</span><strong>{money(grandTotal)}</strong></div>
      <label>Full name<input required value={customer.name} onChange={e=>setCustomer({...customer,name:e.target.value})}/></label><label>Mobile / WhatsApp<input required type="tel" value={customer.phone} onChange={e=>setCustomer({...customer,phone:e.target.value})}/></label><label>Email<input type="email" value={customer.email} onChange={e=>setCustomer({...customer,email:e.target.value})}/></label><label>City<input required value={customer.city} onChange={e=>setCustomer({...customer,city:e.target.value})}/></label><label>Delivery address<textarea required value={customer.address} onChange={e=>setCustomer({...customer,address:e.target.value})}/></label><label>Order note (optional)<textarea value={customer.note} onChange={e=>setCustomer({...customer,note:e.target.value})}/></label>
      <p className="checkout-disclaimer">Karachi delivery: Rs. 300 · Outside Karachi: Rs. 500. Total includes delivery charges.</p><div className="payment-choice"><p className="eyebrow">PAYMENT METHOD</p>
        <label className={customer.payment==='cod'?'payment-option selected':'payment-option'}><input type="radio" name="payment" checked={customer.payment==='cod'} onChange={()=>setCustomer({...customer,payment:'cod'})}/><span><b>Cash on Delivery</b><small>Pay when your order arrives</small></span></label>
        <label className={customer.payment==='sadapay'?'payment-option selected':'payment-option'}><input type="radio" name="payment" checked={customer.payment==='sadapay'} onChange={()=>setCustomer({...customer,payment:'sadapay'})} disabled={!paymentSettings?.sadapay_enabled}/><span><b>SadaPay Direct Transfer</b><small>{paymentSettings?.sadapay_enabled?'Transfer and upload your receipt':'Account details will be added by the store'}</small></span></label>
        <label className={customer.payment==='safepay'?'payment-option selected':'payment-option'}><input type="radio" name="payment" checked={customer.payment==='safepay'} onChange={()=>setCustomer({...customer,payment:'safepay'})} disabled={!paymentSettings?.safepay_enabled}/><span><b>Safepay Online Payment</b><small>{paymentSettings?.safepay_enabled?'Secure online checkout':'Gateway setup is pending'}</small></span></label>
      </div>
      {customer.payment==='sadapay'&&paymentSettings?.sadapay_enabled&&<div className="sadapay-instructions"><h3>Transfer to SadaPay</h3><p><b>Account title:</b> {paymentSettings.sadapay_account_title}</p><p><b>Account / IBAN:</b> {paymentSettings.sadapay_account_number}</p>{paymentSettings.sadapay_bank_name&&<p><b>Bank:</b> {paymentSettings.sadapay_bank_name}</p>}{paymentSettings.sadapay_instructions&&<p>{paymentSettings.sadapay_instructions}</p>}<label>Transaction reference<input required value={paymentReference} onChange={e=>setPaymentReference(e.target.value)} placeholder="Enter transfer reference"/></label><label>Upload payment receipt<input required type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={e=>setProofFile(e.target.files?.[0]||null)}/></label><small>Maximum 5 MB. Admin verification is required before payment is marked Paid.</small></div>}
      <button className="btn btn-gold full" disabled={saving}>{saving?'Processing…':customer.payment==='safepay'?'Continue to Safepay':customer.payment==='sadapay'?'Submit transfer proof':'Place order & get receipt'}</button></form></div>}
    <LiveChat />
  </div></>;
}
