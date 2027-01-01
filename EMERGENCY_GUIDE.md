# Waregos Emergency Guide

What to do when Waregos cannot be used. **Print this page and keep it at the cash register**, because it may not be reachable during an outage. For normal use, see the [User Guide](USER_GUIDE.md).

| Contact | Phone (write by hand) |
|---|---|
| Admin: Raditya | ______________________________ |

## 1. Check the connection

1. Open any other website on the same device.
2. **If it does not open,** the internet is down. Reconnect to Wi-Fi or switch to mobile data. Waregos works on any internet connection.
3. **If it opens but Waregos does not,** the problem is on the Waregos side. Call the admin and continue on paper (section 3).

**If a sale is still in the cart, do not close the page.** The cart survives a refresh or a visit to another menu, but closing the tab or the browser empties it.

## 2. If the connection fails during payment

The sale may or may not have been saved. The screen then shows **Belum pasti tersimpan. Jangan input ulang, tekan Coba lagi.** and locks the cart.

1. Leave the page open. Do not enter the sale again, here or on another device.
2. **Do not write this sale on paper as a new sale.** It may already be saved, and entering it later would count it twice. Write other customers' sales on paper as usual (section 3).
3. When the connection returns, press **Coba lagi**. If the first attempt was saved, the system recognises it and does not create a second sale.
4. Look at the result:
   - **Transaksi Berhasil!**: the sale is complete.
   - The message is gone and **Bayar Sekarang** is back: the system refused the sale. This is **not proof** that it was not saved. Read the error. If you are not sure, ask the admin to look for the sale in **Daftar Nota** before you change the cart or pay again.
   - **Nota ini sudah dibatalkan**: the sale was saved, but the admin cancelled it. It does not count.
   - The message is still there: wait a moment and press **Coba lagi** again. If the login page appears, sign in with the same account; the sale is still waiting in **Kasir / POS**.

**If the cart stays locked** although the connection is back, call the admin. The admin does this, in this order:

1. Open **Daftar Nota** on the admin's own device, and look for the sale by time and amount.
2. Write down whether it was saved, with the invoice number if it was.
3. Only then close the POS tab, and open Waregos again in a **new** tab. Do not use the browser's "reopen closed tab", because it can bring the locked cart back.
4. If the sale was not saved, enter it again. If it was saved, do not.

**If the page was closed before the result was known,** open **Closing** and look at **TRANSAKSI TERAKHIR**. Compare the time and amount with the sale:

- If they match, the sale was saved. Do not enter it again.
- If they do not match, enter the sale again.
- If you are not sure, write it down and ask the admin.

## 3. Sell on paper

Keep serving customers. Record every sale, one line per product:

| Time | Product | Unit (pcs/box) | Qty | Price | Total | Cash or debt | Customer (if debt) | Entered |
|---|---|---|---|---|---|---|---|:---:|
| | | | | | | | | ☐ |
| | | | | | | | | ☐ |
| | | | | | | | | ☐ |
| | | | | | | | | ☐ |
| | | | | | | | | ☐ |
| | | | | | | | | ☐ |
| | | | | | | | | ☐ |
| | | | | | | | | ☐ |

Also write down any debt repayments received: the time, the customer, the amount, and whether it was cash or transfer.

## 4. When Waregos works again

1. Enter each paper sale in **Kasir / POS** and tick **Entered** straight away, so nothing is entered twice.
2. Enter debt repayments in **Hutang**. For a transfer, write "transfer" in the note and copy the customer's name and the amount into the closing notebook.
3. Do this **before the daily closing, on the same day**. A sale is recorded at the time it is entered, so a late entry appears in the next day's figures.
4. Keep the paper until the closing has been checked.

## Other problems

| Problem | What to do |
|---|---|
| Wrong username or password | Check capital letters and use the eye icon to view the password. After five attempts, wait one minute. If it still fails, ask the admin for a new password |
| **Sesi kamu sudah habis** | Sign in again |
| The phone or laptop is broken | Sign in at **https://app.waregos.com** on another device. Saved data is not stored on the broken device |
| The phone or laptop is lost or stolen | Call the admin immediately. The admin resets the password in **Users**, which signs out every device |
| A sale was entered incorrectly | For a cash sale, give the money back. Write down the invoice number, the time and what went wrong, and tell the admin **the same day**, before closing. Do not enter a second sale to balance it out |
| A debt repayment was entered incorrectly | Write down the customer, the time, the wrong amount and the correct amount, and tell the admin **the same day**, before closing. Do not correct it yourself |

## For the admin

1. Open `https://api.waregos.com/health`. A normal response reports the status as ok and the database as connected.
2. Check the UptimeRobot and healthchecks.io alerts to see which part has failed.
3. For server operations and rollback, follow [`deploy/README.md`](deploy/README.md). To test a backup, follow [`docs/restore-drill.md`](docs/restore-drill.md).
4. Do not correct production data with offsetting entries. Note what happened and when, then investigate. The only exception is a debt repayment entered incorrectly, because it cannot be cancelled yet: follow [Correcting a debt repayment](USER_GUIDE.md#correcting-a-debt-repayment).
