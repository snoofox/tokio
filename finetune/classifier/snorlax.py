import argparse
import gc
import json
import math
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

subprocess.run(
    [sys.executable, "-m", "pip", "-q", "install", "sglang[all]", "tqdm", "Pillow"],
    check=True,
)

import sglang as sgl
from PIL import Image
from sglang.srt.parser.conversation import chat_templates
from tqdm.auto import tqdm

HF_REPO = "Qwen/Qwen3-VL-4B-Instruct"
MAX_TOKENS = 16
IMG_SIZE = 512


def load_image(path):
    try:
        img = Image.open(path).convert("RGB")
        img.thumbnail((IMG_SIZE, IMG_SIZE), Image.LANCZOS)
        canvas = Image.new("RGB", (IMG_SIZE, IMG_SIZE), (255, 255, 255))
        canvas.paste(img, ((IMG_SIZE - img.width) // 2, (IMG_SIZE - img.height) // 2))
        return canvas
    except Exception as e:
        return e


CATEGORY_DEFINITIONS = {
    "Tops": "Shirts, t-shirts, blouses, sweaters, sweatshirts, crop tops, tank tops, camisoles, polo shirts, tunics, tube tops, corsets, bustiers, button-downs, pullovers, turtlenecks, henleys, peplum tops, halter tops, off-the-shoulder tops, muscle shirts, flannels, wrap tops, camp shirts, Hawaiian shirts, V-necks, scoop necks, raglan shirts, ringer tees, smocks, shrugs, baseball shirts, jerseys, guayaberas, mock necks, dusters (if sheer), smocked tops, babydoll tops, knit tops, shell tops, peasant blouses, poet shirts, tunic tops, asymmetrical tops, cowl neck tops, keyhole tops, spaghetti strap tops, bolero tops, cold-shoulder tops, ruched tops, tie-front tops, pussy-bow blouses, sleeveless shirts, half-zip pullovers, quarter-zip sweaters, grandad shirts, breton shirts, western shirts, lumberjack shirts, bowling shirts, dickies, crop sweaters, knit vests, twinsets, guernseys, cardigans (if worn as tops), knitted polos.",
    "Bottoms": "Jeans, trousers, skirts, casual shorts, casual leggings, sweatpants, joggers, capris, chinos, cargo pants, culottes, palazzos, sweat shorts, skorts, flared pants, corduroy pants, khakis, leather pants, bermuda shorts, hot pants, gauchos, harem pants, parachute pants, bell-bottoms, jorts, jeggings, bootcut jeans, straight leg pants, pleated pants, mom jeans, boyfriend jeans, wide-leg pants, high-waisted pants, low-rise jeans, skinny jeans, flare jeans, relaxed fit jeans, paperbag waist pants, cropped pants, cropped jeans, pedal pushers, treggings, stretch pants, utility pants, carpenter pants, painter pants, peg leg pants, track shorts (casual), denim shorts, leather shorts, cycling shorts (casual), wrap skirts, pencil skirts, A-line skirts, maxi skirts, mini skirts, midi skirts, pleated skirts, tulle skirts, slip skirts, denim skirts, cargo skirts, tennis skirts (casual), kilt, sarong (if casual wear), stirrup pants, hakama pants.",
    "Dresses": "One-piece garments, gowns, sundresses, rompers, jumpsuits, maxi dresses, mini dresses, midi dresses, wrap dresses, slip dresses, bodycon dresses, shift dresses, shirt dresses, A-line dresses, ball gowns, evening dresses, pinafores, overalls, playsuits, skater dresses, halter dresses, sheath dresses, tea dresses, fit and flare dresses, sweater dresses, cocktail dresses, bandage dresses, smock dresses, peplum dresses, tiered dresses, empire waist dresses, drop waist dresses, tunic dresses, qipao dresses, cheongsam dresses, tent dresses, bouffant dresses, asymmetrical dresses, high-low dresses, ruched dresses, cut-out dresses, cami dresses, slip-on dresses, milkmaid dresses, slip rompers, boiler suits, utility jumpsuits, flight suits, catsuits, unitards (fashion), denim jumpsuits, dungarees, salopettes.",
    "Sets": "Multi-piece outfit listings sold together as a single product, including co-ord sets, matching separates, two-piece sets, three-piece sets, suit sets (blazer + trousers), ethnic sets (kurta + dupatta + bottom), loungewear sets, pajama sets, tracksuit sets, twinsets, skirt sets, shorts sets, co-ordinated tops and bottoms, matching jacket and trouser sets, salwar suit sets, indo-western sets, lehenga sets, sharara sets, dhoti sets, coord dress sets, bikini sets, swimsuit sets, matching holiday sets. Only classify as Sets when the listing explicitly includes multiple coordinated pieces sold together.",
    "Outerwear": "Jackets, coats, blazers, hoodies, cardigans, vests, parkas, ponchos, trench coats, windbreakers, denim jackets, leather jackets, bomber jackets, puffer jackets, pea coats, overcoats, duster coats, capes, fleeces, shackets, track jackets, suit jackets, anoraks, boleros, dusters, raincoats, macs, gilets, chore coats, varsity jackets, moto jackets, blousons, cloaks, waistcoats, tuxedos, Harrington jackets, field jackets, safari jackets, quilted jackets, down jackets, softshell jackets, hardshell jackets, ski jackets (casual), snowboard jackets, coach jackets, trucker jackets, shearling jackets, faux fur coats, teddy coats, camel coats, chesterfield coats, car coats, wrap coats, swing coats, evening coats, opera coats, tailcoats, morning coats, frock coats, smoking jackets, dinner jackets, pelerines, mantles, shawls (outerwear), ruanas, kimonos (outerwear), fleece pullovers, zip-up hoodies.",
    "Footwear": "Shoes, sneakers, boots, sandals, heels, flats, loafers, oxfords, slippers, flip-flops, wedges, mules, brogues, espadrilles, moccasins, clogs, platform shoes, stilettos, ankle boots, knee-high boots, water shoes, boat shoes, slides, chukkas, chelsea boots, combat boots, snow boots, wellingtons, rain boots, pumps, Mary Janes, kitten heels, ballet flats, d'orsay shoes, derbies, monk straps, driving shoes, running shoes, skate shoes, slip-on sneakers, high-top sneakers, low-top sneakers, chunky sneakers, dad shoes, canvas shoes, plimsolls, deck shoes, bluchers, saddle shoes, wingtips, spectator shoes, desert boots, hiking boots, work boots, riding boots, cowboy boots, western boots, slouch boots, over-the-knee boots, thigh-high boots, sock boots, moon boots, galoshes, duck boots, jelly shoes, slingbacks, peep-toe heels, T-strap heels, block heels, spool heels, cone heels, gladiator sandals, thong sandals, sport sandals, huaraches, sabots, babouches, booties, house slippers.",
    "Bags": "Handbags, backpacks, totes, clutches, purses, briefcases, messenger bags, satchels, crossbody bags, fanny packs, duffel bags, bucket bags, hobo bags, waist bags, gym bags, laptop bags, weekend bags, coin purses, sling bags, shoppers, evening bags, minaudieres, saddle bags, barrel bags, bumbags, diaper bags, portfolio bags, pouches, knapsacks, rucksacks, luggage, suitcases, shoulder bags, top handle bags, baguette bags, envelope bags, wristlets, vanity cases, camera bags, box bags, doctor bags, bowling bags, trapeze bags, frame bags, foldover bags, daypacks, hiking backpacks, rolling backpacks, carry-on luggage, check-in luggage, hard-shell suitcases, soft-shell suitcases, garment bags, toiletry bags, wash bags, cosmetic bags, makeup bags, dry bags, beach bags, straw bags, woven bags, net bags, market bags, document cases, attache cases, laptop sleeves.",
    "Jewellery": "Necklaces, rings, earrings, bracelets, watches, brooches, pendants, anklets, body chains, cufflinks, chokers, bangles, pins, tie clips, charms, belly rings, nose rings, lockets, studs, hoops, drop earrings, chandeliers, tennis bracelets, signet rings, wedding bands, engagement rings, chain necklaces, collar necklaces, grillz, toe rings, smartwatches, pocket watches, chronographs, dive watches, dress watches, aviation watches, fitness trackers, beaded necklaces, pearl necklaces, statement necklaces, lariat necklaces, multi-strand necklaces, nameplate necklaces, dog tags, amulets, talismans, cocktail rings, eternity rings, stackable rings, midi rings, pinky rings, claddagh rings, huggie earrings, ear cuffs, threader earrings, barbell earrings, gauges, ear plugs, cartilage earrings, lip rings, eyebrow rings, nipple rings, dermal anchors, charm bracelets, cuff bracelets, friendship bracelets, ID bracelets, magnetic bracelets, ankle bracelets, collar pins, lapel pins, tie tacks, tie bars.",
    "Headwear": "Hats, caps, beanies, hair accessories, headbands, bandanas, turbans, visors, fedoras, berets, scrunchies, hair clips, fascinators, bucket hats, sun hats, baseball caps, snapbacks, panama hats, cowboy hats, tiaras, hairpins, barrettes, bowlers, top hats, pork pie hats, newsboy caps, flat caps, trapper hats, deerstalkers, boaters, cloches, bonnets, crowns, hair ties, bobby pins, trucker caps, dad hats, fitted caps, five-panel caps, ivy caps, baker boy caps, ascot caps, kufis, taqiyahs, kippahs, yarmulkes, mitres, sombreros, trilbies, homburgs, outback hats, safari hats, pith helmets, boonie hats, sou'westers, straw hats, floppy hats, cartwheel hats, pillbox hats, fascinator hats, balaclavas, ski masks, earmuffs (headband style), headwraps, durags, wave caps, snoods, hairbands, alice bands, claw clips, jaw clips, banana clips, french pleat pins, hair sticks, hair combs, diadems, circlets.",
    "Activewear": "Gym wear, sports bras, yoga pants, athletic shorts, tracksuits, swimwear, bikinis, swimsuits, trunks, board shorts, rash guards, athletic leggings, performance wear, compression shirts, running gear, cycling shorts, wetsuits, unitards, leotards, workout tank tops, tennis skirts, ski pants, base layers, running tights, gym stringers, active jackets, sports jerseys, martial arts gis, snowsuits, swim briefs, one-piece swimsuits, tankinis, beach cover-ups, jogging suits, warm-up suits, track pants, sweatpants (athletic), athletic joggers, running shorts, compression shorts, biker shorts, gym shorts, basketball shorts, soccer shorts, football pants, baseball pants, volleyball shorts, tennis dresses, golf shirts, golf pants, moisture-wicking tees, dry-fit shirts, muscle tanks, racerback tanks, long-sleeve workout tops, quarter-zip athletic pullovers, wind pants, ski jackets, snowboard pants, thermal underwear (active), dancewear, ballet leotards, tights (dance), gymnastics leotards, swim caps, speedos, jammers, boardshorts, surf leggings, dry suits, dive suits, tri suits, cycling jerseys, cycling bibs.",
    "Ethnicwear": "Traditional clothing, sarees, kurtas, hanbok, kimonos, abayas, hijabs, lehengas, qipaos, kaftans, shalwar kameez, dirndls, dashikis, jilbabs, thobes, dupattas, cholis, sherwanis, ghagras, cheongsams, jubbas, niqabs, burqas, sarongs, dhoti, lungi, kurti, anarkalis, bandhgalas, kente, boubous, abaca, ao dai, baju kurung, churidar, patiala salwar, pathani suit, nehru jacket, jodhpuri suit, achkan, angarkha, jamdani, banarasi saree, kanjeevaram saree, chikankari kurta, phulkari, bandhani, ikat, kalamkari, pashmina shawl, mekhela chador, mundu, veshti, kebaya, batik shirt, barong tagalog, malong, sarong kebaya, songket, sampot, sinh, changshan, hanfu, yukata, jinbei, hakama, qashqai dress, dishdasha, kandura, bisht, keffiyeh, agal, kufi, jalabiya, takchita, djellaba, fustanella, kilt, tartan, lederhosen, kuspuk, huipil, rebozo, sarape, poncho (traditional), guayabera, ruana, manta.",
    "Innerwear": "Lingerie, underwear, panties, daily bras, socks, sleepwear, shapewear, robes, nightgowns, pajamas, thermals, boxers, briefs, hosiery, tights, thongs, boyshorts, bralettes, camisole sets, slips, garters, bodysuits, long johns, nightshirts, boxer briefs, hipsters, negligees, peignoirs, chemises, stockings, pantyhose, push-up bras, padded bras, underwire bras, wireless bras, nursing bras, strapless bras, stick-on bras, multi-way bras, balconette bras, plunge bras, demi bras, bandeaus, g-strings, v-strings, tangas, french knickers, control briefs, maternity underwear, period panties, longline bras, bustiers (innerwear), corselets, waist cinchers, girdles, spanx, thigh shapers, control tights, sheer tights, opaque tights, fishnets, knee-high socks, thigh-high socks, ankle socks, no-show socks, crew socks, dress socks, toe socks, grip socks, thermal socks, boot socks, leg warmers (innerwear), silk pajamas, flannel pajamas, onesie pajamas, sleep shirts, sleep shorts, bathrobes, dressing gowns, housecoats, smoking jackets (innerwear), bed jackets, teddy lingerie, babydolls.",
    "Accessories": "Belts, sunglasses, scarves, gloves, ties, wallets, bow ties, suspenders, umbrellas, keychains, face masks, pocket squares, mittens, ear muffs, leg warmers, shawls, wraps, cardholders, lanyards, money clips, passport covers, braces, eyeglasses, reading glasses, neckties, ascots, cravats, cummerbunds, aviator sunglasses, wayfarer sunglasses, cat-eye sunglasses, round sunglasses, polarized sunglasses, blue light glasses, contact lenses (fashion), infinity scarves, blanket scarves, pashminas, silk scarves, neckerchiefs, bandanas (accessory), winter gloves, leather gloves, driving gloves, touchscreen gloves, fingerless gloves, opera gloves, gauntlets, skinny ties, wide ties, knit ties, bolo ties, clip-on ties, leather belts, fabric belts, chain belts, obi belts, waist belts, skinny belts, wide belts, reversible belts, webbing belts, bifold wallets, trifold wallets, zip-around wallets, checkbook covers, coin pouches, RFID wallets, minimalist wallets, phone cases, tablet sleeves, laptop cases (if not bags), parasols, walking sticks, canes, key rings, badge holders, id lanyards, mask chains, hat bands, shoe laces, shoe charms, boot straps, collar stays, lapel flowers.",
    "Uncategorized": "Items that are not fashion products, items that cannot be worn, objects, furniture, electronics, homeware, beauty products, makeup, skincare, food, completely ambiguous items, non-apparel merchandise, gift cards, home decor, toys, books, sporting goods equipment, cosmetics, perfumes, fragrances, phones, laptops, computers, cameras, headphones, speakers, chargers, cables, batteries, TVs, appliances, kitchenware, pots, pans, plates, bowls, cups, mugs, cutlery, utensils, glassware, towels, bedding, sheets, blankets, pillows, cushions, rugs, carpets, curtains, blinds, lamps, lighting, chairs, tables, desks, sofas, beds, cabinets, shelves, art, posters, frames, vases, candles, plants, flowers, gardening tools, hardware, tools, car parts, automotive accessories, bicycles, skateboards, scooters, sporting goods, fitness equipment (weights, mats), musical instruments, games, puzzles, crafts, art supplies, stationery, pens, notebooks, office supplies, pet supplies, dog beds, cat toys, collars, leashes, baby gear, strollers, car seats, diapers, bottles, health supplies, vitamins, supplements, groceries, snacks, beverages, cleaning supplies, detergents.",
}

CATEGORIES = tuple(CATEGORY_DEFINITIONS.keys())

SYSTEM = (
    "You are an expert e-commerce catalog auditor. Your task is to classify products into exactly one of the defined categories based on their Title and Image.\n"
    "If the Title and Image conflict, use the Image to decide the final category if the category depends on visual shape or design. However, use the Title to decide the final category if the category depends on intended use case or material. If the item is completely ambiguous or not a fashion product, output 'Uncategorized'.\n\n"
    "Follow these strict category definitions:\n"
    + "\n".join(f"- {k}: {v}" for k, v in CATEGORY_DEFINITIONS.items())
    + "\n\nOutput ONLY the exact category name."
)

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--products", default="./products.json")
    ap.add_argument("--output", default="./output.jsonl")
    ap.add_argument("--errors", default="./errors.jsonl")
    ap.add_argument("--img-dir", default="images")
    ap.add_argument("--model", default=HF_REPO)
    ap.add_argument("--batch", type=int, default=512)
    ap.add_argument("--mem-fraction", type=float, default=0.70)
    ap.add_argument("--workers", type=int, default=16)
    args = ap.parse_args()

    with open(args.products) as fh:
        rows = (
            [json.loads(l) for l in fh if l.strip()]
            if args.products.endswith(".jsonl")
            else json.load(fh)
        )

    for r in rows:
        if "ID" in r:
            r["id"] = r["ID"]
        r["id"] = str(r["id"])  # Ensure IDs are always strings

    # ids already written — lets us resume an interrupted run
    done = set()
    if Path(args.output).exists():
        with open(args.output) as fh:
            for line in fh:
                try:
                    done.add(str(json.loads(line)["id"]))
                except Exception:
                    pass

    work = []
    with open(args.errors, "a") as errs:
        for r in rows:
            if r["id"] in done:
                continue
            if "image_path" not in r:
                safe_id = str(r["id"]).replace("/", "_").replace(":", "_")
                r["image_path"] = str(Path(args.img_dir) / f"{safe_id}.jpg")
            img = Path(r["image_path"])
            if not img.exists() or img.stat().st_size <= 512:
                err_row = r.copy()
                err_row["error"] = "no image"
                errs.write(json.dumps(err_row, ensure_ascii=False) + "\n")
                continue
            work.append(r)

    print(f"{len(work)} to classify, {len(done)} already done")
    if not work:
        raise SystemExit(0)

    conv_tmpl = chat_templates["qwen2-vl"]
    llm = sgl.Engine(
        model_path=args.model,
        dtype="bfloat16",
        tp_size=1,
        mem_fraction_static=args.mem_fraction,
        trust_remote_code=True,
        log_level="warning",
        chat_template="qwen2-vl",
    )
    sampling_params = {
        "temperature": 0.0,
        "max_new_tokens": MAX_TOKENS,
        "regex": r"^(" + "|".join(CATEGORIES) + r")$",
    }

    with open(args.output, "a") as out, open(args.errors, "a") as errs:
        for i in tqdm(range(0, len(work), args.batch), desc="Classifying"):
            batch = work[i : i + args.batch]
            try:
                prompts, images = [], []
                for r in batch:
                    conv = conv_tmpl.copy()
                    conv.system_message = SYSTEM
                    title = r.get("title", r.get("Title", ""))
                    title_text = f"### Title: {title} ###\n" if title else ""
                    conv.append_message(
                        conv.roles[0],
                        f"### Image: ###\n{conv.image_token}\n{title_text}\nBased on the image and title above, what is the exact fashion category of this item?",
                    )
                    conv.append_message(conv.roles[1], "")
                    prompts.append(conv.get_prompt())
                with ThreadPoolExecutor(max_workers=args.workers) as pool:
                    raw = list(pool.map(load_image, [r["image_path"] for r in batch]))

                # filter out per-image failures — only bad products go to errors
                valid_rows, valid_prompts, images = [], [], []
                for r, prompt, result in zip(batch, prompts, raw):
                    if isinstance(result, Exception):
                        err_row = r.copy()
                        err_row["error"] = str(result)
                        errs.write(
                            json.dumps(err_row, ensure_ascii=False) + "\n"
                        )
                    else:
                        valid_rows.append(r)
                        valid_prompts.append(prompt)
                        images.append(result)

                if not images:
                    continue
                batch, prompts = valid_rows, valid_prompts

                outputs = llm.generate(
                    prompt=prompts,
                    sampling_params=sampling_params,
                    image_data=images,
                    return_logprob=True,
                )
                for r, result in zip(batch, outputs):
                    title = r.get("title", r.get("Title", ""))
                    prev_category = r.get("category", r.get("Category", ""))
                    # confidence = joint prob of all output tokens
                    token_logprobs = [
                        lp
                        for lp, _, _ in (
                            result.get("meta_info", {}).get("output_token_logprobs")
                            or []
                        )
                    ]
                    confidence = (
                        round(math.exp(sum(token_logprobs)), 4)
                        if token_logprobs
                        else None
                    )
                    out.write(
                        json.dumps(
                            {
                                "id": r["id"],
                                "title": title,
                                "prev_category": prev_category,
                                "suggested_category": result["text"],
                                "confidence": confidence,
                            },
                            ensure_ascii=False,
                        )
                        + "\n"
                    )
                out.flush()

            except Exception as e:
                print(f"batch {i // args.batch} failed: {e}")
                for r in batch:
                    err_row = r.copy()
                    err_row["error"] = str(e)
                    errs.write(json.dumps(err_row, ensure_ascii=False) + "\n")
                errs.flush()
                gc.collect()

    llm.shutdown()
    print(f"Done → {args.output}")
