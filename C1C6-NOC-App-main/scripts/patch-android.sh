#!/bin/sh
# Run after `cap sync android`.
# 1) Network security config: also trust CAs the user installed on the phone.
# 2) FM certificate: skip the check for fm.zong.com.pk only (user choice, 15 Dec).
set -e
mkdir -p android/app/src/main/res/xml
cp android-extra/network_security_config.xml android/app/src/main/res/xml/
M=android/app/src/main/AndroidManifest.xml
grep -q networkSecurityConfig $M || sed -i 's|<application|<application android:networkSecurityConfig="@xml/network_security_config"|' $M
J=$(find android -path '*inappbrowser*' -name InAppBrowser.java | head -1)
if ! grep -q 'nocHost' "$J"; then
  sed -i '/public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {/r android-extra/FmTrust.snippet' "$J"
fi
grep -c nocHost "$J"
