# Waregos User Guide

How to run a shop day with Waregos. The application interface is in Indonesian, so button and menu names appear here exactly as on screen, with an English explanation where needed.

If the application or the internet is down, use the [Emergency Guide](EMERGENCY_GUIDE.md).

- [Roles](#roles)
- [Signing in and out](#signing-in-and-out)
- [Cashier guide](#cashier-guide)
- [Admin guide](#admin-guide)

## Roles

| Menu | Purpose | Cashier (Kasir) | Admin |
|---|---|:---:|:---:|
| **Dashboard** | Today's figures and product warnings | Yes | Yes |
| **Kasir / POS** | Sell goods | Yes | Yes |
| **Produk** | Look up prices and stock | View only | Yes |
| **Closing** | Compare the cash drawer with the system and save the count | Yes | Yes |
| **Hutang** | Customer debt and repayments | Yes | Yes |
| **Pembelian** | Record incoming goods and opening stock | No | Yes |
| **Daftar Nota** | See the sales of a day and cancel a wrong one | No | Yes |
| **Laporan** | Sales, profit and stock reports | No | Yes |
| **Users** | Manage accounts and passwords | No | Yes |
| **Audit Log** | See who did what, and when | No | Yes |

Cashiers never see purchase prices or profit per product.

## Signing in and out

1. Open **https://app.waregos.com** in a browser on a phone or laptop.
2. Enter your username and password, then press **Masuk**. The eye icon shows the password as you type.
3. On a phone, open the menu with the three-line button at the top left.

A cashier stays signed in for up to 7 days, an admin for up to 12 hours. On a shared device, always sign out before someone else takes over, with the exit icon beside your name at the bottom of the menu. Otherwise the next person may see your cart, and their sales may be recorded under the wrong name.

**Forgotten password:** an admin sets a new one from the **Users** menu. After five sign-in attempts within a minute, wait one minute before trying again.

## Cashier guide

**Use one tab for Kasir / POS.** Do not open it in a second tab and do not duplicate the tab. Each tab keeps its own cart, so the same sale could be saved twice.

### Cash sale

1. Open **Kasir / POS**.
2. Type the product name, SKU or barcode in the search box, then select the product. If it is sold both per piece and per package, choose the correct line, for example `pcs` or `Box isi 5`.
3. Adjust the quantity with **−** and **+**. Remove a line with **×**, or empty the cart with **Kosongkan**.
4. Keep **Tunai** selected and enter the money received under **UANG DITERIMA**, or press one of the suggested amounts.
5. Check **Total Belanja** (total) and **Kembalian** (change).
6. Press **Bayar Sekarang** once. The sale is saved when **Transaksi Berhasil!** appears.
7. Hand over the change, then press **Transaksi Baru** for the next customer.

### Sale on credit

1. Fill the cart as for a cash sale, then select **Hutang**.
2. Enter the customer's name. If it appears in the suggestions, select it so that the debt stays under one name.
3. Press **Bayar Sekarang**. The full amount is added to the customer's debt.

### Debt repayment

1. Open **Hutang** and select the customer to see their history and balance.
2. Press **Catat Pembayaran**, enter the amount under **JUMLAH BAYAR**, then confirm with **Catat Pembayaran**.
3. For a repayment by transfer, write "transfer" under **CATATAN (OPSIONAL)** before confirming. Also write the customer's name and the amount in the closing notebook.

Closing counts every repayment as cash, including transfers.

A repayment cannot exceed the outstanding debt. Use **Catat Hutang** only for debt that did not come from a POS sale. A credit sale in the POS is recorded automatically, and entering it again would double the debt.

**If an error appears when you save,** the repayment may already be recorded. Do not press the button again yet. Select the customer and look for it in the history. A customer who has now paid in full disappears from the list. Save again only if it is not there. If you are not sure, ask the admin. Do the same for **Catat Hutang**.

**If a repayment was entered incorrectly,** it cannot be cancelled. Write down the customer, the time, the wrong amount and the correct amount, and tell the admin **the same day**, before closing. Do not correct it yourself. The admin follows [Correcting a debt repayment](#correcting-a-debt-repayment).

### Daily closing

1. Open **Closing** and check that the date is correct. Only today and yesterday can be closed; older dates can only be viewed.
2. Count the cash in the drawer. Subtract the change you started the day with (**uang awal laci**), and add back any cash taken out during the day. Do not subtract debt repayments: **Kas tunai dari sistem** already includes them, shown as **Bayar hutang**.
3. Enter the result under **KAS AKTUAL (HITUNG FISIK)** and read the comparison:

   | Result | Meaning |
   |---|---|
   | **Kas sesuai!** | The cash matches the system |
   | **Kas lebih** | There is more cash than recorded |
   | **Kas kurang** | There is less cash than recorded |

4. If there is a difference, write the reason under **CATATAN**. It is required for **Kas lebih** and **Kas kurang**, and optional when the cash matches.
5. Press **Tutup Buku** once. The count is saved when it appears under **Hasil Tutup Buku** with your name and the time.

**Example.** The day started with Rp 200.000 in change, **Kas tunai dari sistem** shows Rp 500.000, and Rp 50.000 was taken out of the drawer during the day. The drawer now holds Rp 650.000:

| Step | Amount |
|---|---:|
| Cash in the drawer | Rp 650.000 |
| Minus the starting change (**uang awal laci**) | − Rp 200.000 |
| Plus the cash taken out today | + Rp 50.000 |
| **Enter under KAS AKTUAL** | **Rp 500.000** |

Rp 500.000 equals the system, so the result is **Kas sesuai!**

**If the drawer holds less than the starting change,** even after adding back the cash taken out, enter **0** under **KAS AKTUAL** and write the shortage under **CATATAN**. Example: the day started with Rp 200.000 and the drawer holds Rp 150.000. Enter 0 and write "laci kurang 50.000 dari uang awal". Write the note even if the screen shows **Kas sesuai!**, because the shortage is not visible anywhere else.

**If the page stays open past midnight (WITA),** the screen shows **Hari sudah berganti** and asks which date you counted: **Tutup tanggal kemarin** or **Pindah ke hari ini**. Nothing is saved yet and what you typed stays. Check the figures, then press **Tutup Buku**. A past date you chose yourself is never changed.

**Closing does not lock the day.** Sales, debt repayments and cancellations are still possible afterwards. If one of them changes the expected cash, the screen shows **Kas sistem berubah** with the amount. Count again and press **Tutup Buku** again: the newest result is the valid one (**Berlaku**), and the earlier ones stay in the list. A saved result cannot be edited or deleted.

**If the cash changes while you are counting,** nothing is saved and the new figure appears. What you typed stays on the screen. Check the difference again, then press **Tutup Buku**.

**If the connection drops while saving,** check **Hasil Tutup Buku** before pressing the button again. A double entry does no harm.

**If the result is Kas kurang, check for transfers first.** A repayment by transfer is counted as cash but is not in the drawer, so the cash looks short by exactly that amount. Add up the transfers in the closing notebook for that day. To check a note, open **Hutang** and select the customer. Customers who have paid in full are no longer listed there, so for them use the notebook.

### Messages you may see

| Message | What to do |
|---|---|
| **Habis** or **Stok kurang** | The system has too little stock. If the goods are on the shelf, tell the admin so the stock can be corrected |
| **Ada harga yang berubah** | A price was updated. Check the new total with the customer, then press **Bayar Sekarang** again |
| **Bayar Sekarang** cannot be pressed | The cart is empty, or something is still missing. Read the message above the button, for example the money received is less than the total or the customer's name is missing |
| **Sesi kamu sudah habis** | Sign in again |
| **Belum pasti tersimpan** in **Kasir / POS** | The connection failed during payment and the cart is locked. Do not enter the sale again. Press **Coba lagi** and follow the [Emergency Guide](EMERGENCY_GUIDE.md#2-if-the-connection-fails-during-payment) |
| **Server tidak bisa dihubungi** | The red bar at the top goes away by itself when the server is back. Until then, follow the [Emergency Guide](EMERGENCY_GUIDE.md) |

### If you make a mistake

Only an admin can cancel a completed sale. For a cash sale, give the money back. Then write down the invoice number, the time and what went wrong, and tell the admin **the same day**, before closing. Do not enter a second sale to balance it out.

## Admin guide

### Adding a product

1. Open **Produk** and press **Tambah Produk**.
2. Enter the name, category, unit, purchase price and selling price. The unit is the smallest one the shop sells, such as `pcs`. The selling price must be higher than the purchase price.
3. Set the minimum stock and how many days before expiry the warning should appear.
4. Save. Stock is still zero; add it through **Pembelian**.

### Selling by the box or carton

1. In **Produk**, edit the product and press **Kelola kemasan**.
2. Enter the package name and the number of base units it contains.
3. Select **Bisa dijual** and enter the selling price per package. The barcode is optional.
4. Press **Simpan Kemasan**.

Stock is always counted in the base unit: selling one `Box isi 5` removes 5 pieces. The package size cannot be edited. To change it, delete the package and create a new one.

### Receiving goods and entering opening stock

Open **Pembelian** and choose the right button:

| Button | Use it for |
|---|---|
| **Catat Pembelian** | New goods from a supplier. Counts as spending |
| **Saldo Awal** | Goods already in the shop when Waregos was first used. Does not count as spending |

1. Search for each product and add it.
2. If the product has a package marked **Bisa dibeli**, choose the **Satuan** you bought: the base unit or the package, such as `Dus isi 24`. Other products have no **Satuan** choice and always use the base unit.
3. Enter the quantity, purchase price and expiry month. For goods with different expiry dates, or part in boxes and part loose, use **+ Batch lain (kedaluwarsa berbeda)**.
4. Check the total and any warnings, then press **Simpan** or **Simpan Saldo Awal**.

Enter the quantity and purchase price **per chosen unit**, as on the supplier's note. For 2 cartons of 24 at Rp50,000 each, choose `Dus isi 24`, then enter 2 at Rp50,000. The form shows `= 48 pcs` and a total of Rp100,000, and works out the cost per piece itself.

Changing **Satuan** clears the purchase price, so choose the unit first. If the carton is not in the list, add the package in **Produk** first with **Bisa dibeli** selected, or enter the base unit: 48 pieces with the price per piece.

**If an error appears when you save,** the purchase or opening stock may already be recorded. Before you save again, open **Pembelian** in a new tab and look for it at the top of the list by time and total. Save again only if it is not there. Saving twice adds the stock twice.

**Saved purchases cannot be edited or deleted**, so check them against the supplier's note first. Correct mistakes as described below.

### Correcting stock or cost

| Problem | Action in **Produk** |
|---|---|
| Expired, damaged, lost or miscounted goods | **Koreksi stok**, then choose **Kedaluwarsa**, **Rusak**, **Hilang** or **Koreksi hitung** |
| Wrong unit cost | Edit the product, then **Koreksi modal** and enter the reason |

Lost goods and count corrections require a note. A cost correction applies only to future sales. Both are recorded in the audit log.

### Cancelling a sale

Do this in the evening, **before** counting the cash in **Closing**. If the day was already closed, count again and press **Tutup Buku** again afterwards.

1. Open **Daftar Nota**. It shows today's sales; choose another date if needed. All times are WITA.
2. Find the invoice number the cashier wrote down and press **Batalkan**.
3. Check the goods and the total, then press **Ya, Batalkan Nota**. This cannot be undone.

The goods return to stock. A cancelled cash sale lowers the expected cash in **Closing**; a cancelled credit sale lowers the customer's debt.

| Sale | Can it be cancelled here? |
|---|---|
| Cash, today | Yes |
| Cash, before today | No. It would change the expected cash of a day that was already counted. Give the invoice number to Raditya |
| Credit (**Hutang**), any date | Yes. The sales figures of that date change too. It is refused when the customer's remaining debt is smaller than the sale |

If the connection drops while cancelling, check the status in the list before trying again. Do not use a stock correction as a substitute: it fixes the stock but leaves the sales figures and any customer debt wrong.

### Correcting a debt repayment

A repayment cannot be cancelled yet, so this is the only case where a balancing entry is allowed. Do it the same day, before closing.

1. Open **Hutang** and press **Catat Hutang**. Enter the same customer name as on the repayment and the full wrong amount, and write the reason in the note. This restores the customer's debt.
2. If the customer did pay, enter the correct amount again with **Catat Pembayaran**.
3. At closing, write the reason under **CATATAN**. **Catat Hutang** does not lower the cash in **Closing**, so the cash looks short by the full wrong amount and the note is required.

Example: Rp 50.000 was entered, but the customer paid Rp 30.000. Enter a debt of Rp 50.000, then a repayment of Rp 30.000. Closing counts Rp 80.000 in repayments while the drawer holds Rp 30.000, so the cash is short by Rp 50.000.

### Reviewing the business

- **Dashboard** shows today's sales, products near or past expiry, and *dead stock*: goods that have not sold for 30 days or more.
- **Produk** shows stock in red when it is at or below the minimum.
- **Laporan** has four tabs: **Harian** (daily), **Bulanan** (monthly), **Produk** (products) and **Stok** (stock movements).
- **Audit Log** shows sign-ins and changes by user.

### Managing accounts

1. Open **Users** and add a user with the role **Kasir** or **Admin**. Give each person their own account.
2. Use a long password that is not used anywhere else, such as four unrelated words. The application accepts 8 to 72 characters.
3. To replace a password, use **Reset Password**. This signs the user out on every device.
4. When someone stops working at the shop, deactivate the account. Their history is kept.
