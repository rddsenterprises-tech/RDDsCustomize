import React,{useState} from 'react';
import {ArrowLeft,ShoppingBag,Plus,Minus,X,ShieldCheck,Truck,RotateCcw} from 'lucide-react';

export default function ProductDetail({product,onBack,cart,onAdd,onRemove,total,money,onCheckout}){
 const [activeImage,setActiveImage]=useState(0);
 const images=[...(product.image_urls||[]),...(product.image_url?[product.image_url]:[])].filter((url,i,all)=>url&&all.indexOf(url)===i).slice(0,3);
 const sizes=Array.isArray(product.size_options)?product.size_options:[];
 const sizeVariants=Array.isArray(product.size_variants)?product.size_variants:[];
 const variants=Array.isArray(product.color_variants)?product.color_variants:[];
 const colors=variants.length?variants.map(v=>v.name):(Array.isArray(product.color_options)?product.color_options:[]);
 const [selectedSize,setSelectedSize]=useState('');
 const [selectedColor,setSelectedColor]=useState('');
 const [quantity,setQuantity]=useState(1);
 const saleActive=product.special_price!=null&&Number(product.special_price)>0&&Number(product.special_price)<Number(product.price);
 const selectedColorVariant=variants.find(v=>v.name===selectedColor);
 const selectedSizeVariant=sizeVariants.find(v=>v.name===selectedSize);
 const regularVariantPrice=Math.max(0,Number(product.price)+Number(selectedColorVariant?.price_adjustment||0)+Number(selectedSizeVariant?.price_adjustment||0));
 const saleDiscount=saleActive?Number(product.price)-Number(product.special_price):0;
 const effectivePrice=Math.max(0,regularVariantPrice-saleDiscount);
 const needsSelection=(sizes.length>0&&!selectedSize)||(colors.length>0&&!selectedColor);
 const selectedVariant=variants.find(v=>v.name===selectedColor);
 const galleryImages=[...(selectedVariant?.image_url?[selectedVariant.image_url]:[]),...images].filter((url,i,all)=>url&&all.indexOf(url)===i).slice(0,4);
 const add=()=>{if(needsSelection)return;for(let i=0;i<quantity;i++)onAdd({...product,price:effectivePrice,selected_size:selectedSize||null,selected_color:selectedColor||null});};
 return <main className="product-detail-page">
  <div className="product-detail-top"><button className="product-back" onClick={onBack}><ArrowLeft size={16}/> Back to collection</button><span>RDDS CUSTOMIZED <i>/</i> PRODUCT DETAILS</span></div>
  <div className="product-detail-layout"><section className="product-detail-main">
   <div className="product-detail-gallery"><div className="product-detail-image">{galleryImages[activeImage]?<img src={galleryImages[activeImage]} alt={product.name}/>:<div className="product-detail-placeholder">✧</div>}<span className="detail-tag">{product.tag||'Made to order'}</span></div>
    {galleryImages.length>1&&<div className="product-detail-thumbs">{galleryImages.map((url,i)=><button key={url} className={activeImage===i?'active':''} onClick={()=>setActiveImage(i)}><img src={url} alt={product.name+' view '+(i+1)}/></button>)}</div>}
   </div>
   <div className="product-detail-copy"><p className="eyebrow">MADE TO BE YOURS</p><h1>{product.name}</h1><div className="detail-price">{saleActive?<><s style={{opacity:.55,fontSize:'.78em',marginRight:10}}>{money(regularVariantPrice)}</s><strong>{money(effectivePrice)}</strong><small style={{display:'inline-block',marginLeft:10,color:'#d45b78',fontWeight:700}}>{Math.round((1-effectivePrice/regularVariantPrice)*100)}% OFF</small></>:money(regularVariantPrice)}</div><p className="detail-description">{product.description||'A thoughtfully customized piece, created to make your moments and spaces more personal.'}</p>
    {(sizes.length>0||colors.length>0)&&<div className="detail-variant-options">
     {sizes.length>0&&<div className="detail-option-group"><span className="detail-option-title">Choose size</span><div className="detail-size-choices">{sizes.map(size=><button type="button" key={size} className={selectedSize===size?'selected':''} aria-pressed={selectedSize===size} onClick={()=>setSelectedSize(size)}>{size}</button>)}</div></div>}
     {colors.length>0&&<div className="detail-option-group"><span className="detail-option-title">Choose colour</span><div className="detail-color-choices">{colors.map(color=>{const variant=variants.find(v=>v.name===color);return <button type="button" key={color} className={selectedColor===color?'selected':''} aria-pressed={selectedColor===color} onClick={()=>{setSelectedColor(color);setActiveImage(0);}}><span className="detail-color-image">{variant?.image_url?<img src={variant.image_url} alt=""/>:<i/>}</span><span>{color}</span></button>})}</div></div>}
    </div>}
    <div className="detail-benefits"><span><ShieldCheck/> Quality checked</span><span><Truck/> Delivery across Pakistan</span><span><RotateCcw/> Made with care</span></div>
    <div className="detail-buy-row"><div className="detail-quantity"><button onClick={()=>setQuantity(q=>Math.max(1,q-1))}><Minus size={15}/></button><b>{quantity}</b><button onClick={()=>setQuantity(q=>q+1)}><Plus size={15}/></button></div><button className="btn btn-blue detail-add" disabled={needsSelection} onClick={add}>Add to cart <ShoppingBag size={17}/></button></div>
    {needsSelection&&<p className="detail-custom-note">Please select the available size and colour before adding this product to your cart.</p>}
    <p className="detail-custom-note">Need a name, photo or special design? Add your customization instructions during checkout.</p>
   </div>
  </section>
  <aside className="detail-cart-panel"><div className="detail-cart-heading"><div><p className="eyebrow">YOUR SELECTION</p><h2>Shopping cart</h2></div><span>{cart.length} items</span></div>
   {cart.length?<div className="detail-cart-list">{cart.map((item,i)=><div className="detail-cart-item" key={item.id+'-'+i}><div className="detail-cart-thumb">{item.image_url?<img src={item.image_url} alt=""/>:<span>✧</span>}</div><div className="detail-cart-item-copy"><b>{item.name}</b><small>{[item.selected_size,item.selected_color].filter(Boolean).join(' · ')||money(item.price)}</small><small>{money(item.price)}</small></div><button aria-label="Remove item" onClick={()=>onRemove(i)}><X size={15}/></button></div>)}</div>:<div className="detail-cart-empty"><ShoppingBag/><p>Your cart is empty</p><small>Choose a product to get started.</small></div>}
   <div className="detail-cart-total"><span>Subtotal</span><b>{money(total)}</b></div><button className="btn btn-gold detail-checkout" disabled={!cart.length} onClick={onCheckout}>Proceed to checkout <ShoppingBag size={16}/></button><small className="detail-cart-foot">Secure checkout · Cash on Delivery</small>
  </aside></div>
 </main>;
}
