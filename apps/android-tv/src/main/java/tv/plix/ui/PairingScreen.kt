package tv.plix.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Button
import androidx.tv.material3.Card
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import tv.plix.pairing.DeviceNamePolicy
import tv.plix.pairing.PinEntryState
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.TvScreen
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape
import tv.plix.ui.theme.plixCardBorder
import tv.plix.ui.theme.plixCardGlow
import tv.plix.ui.theme.plixCardScale
import tv.plix.ui.theme.plixCardShape

@Composable
fun PairingScreen(
    serverUrl: String,
    serverLabel: String,
    manualServerEntry: Boolean,
    onManualServerEntry: () -> Unit,
    onServerUrlChange: (String) -> Unit,
    pinEntry: PinEntryState,
    onPinDigit: (Char) -> Unit,
    onPinBackspace: () -> Unit,
    suggestedDeviceName: String,
    systemDeviceName: String?,
    nameSuffix: String,
    onPairWithName: (deviceName: String) -> Unit,
    error: String?,
    busy: Boolean,
    modifier: Modifier = Modifier,
) {
    val pinFocus = remember { FocusRequester() }
    var namingDevice by remember { mutableStateOf(false) }
    var nameDraft by remember(suggestedDeviceName, namingDevice) {
        mutableStateOf(suggestedDeviceName)
    }

    LaunchedEffect(error) {
        if (error != null) {
            namingDevice = false
        }
    }

    BackHandler(enabled = namingDevice && !busy) {
        namingDevice = false
    }

    LaunchedEffect(namingDevice) {
        if (!namingDevice) {
            pinFocus.requestFocus()
        }
    }

  TvScreen(modifier = modifier) {
    if (namingDevice) {
      DeviceNameStep(
        nameDraft = nameDraft,
        onNameDraftChange = { nameDraft = it },
        busy = busy,
        onConfirm = {
          onPairWithName(
            DeviceNamePolicy.resolveOnConfirm(
              userEntered = nameDraft,
              fallbackSuggestion = suggestedDeviceName,
            ),
          )
        },
        onCancel = {
          onPairWithName(
            DeviceNamePolicy.resolveOnCancel(
              systemDeviceName = systemDeviceName,
              randomSuffix = nameSuffix,
            ),
          )
        },
      )
      return@TvScreen
    }

    Column(
      modifier = Modifier.fillMaxSize(),
      verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceXl.dp, Alignment.CenterVertically),
      horizontalAlignment = Alignment.CenterHorizontally,
    ) {
      Text(text = "Pair this TV", style = MaterialTheme.typography.displaySmall)
      Text(
        text = "Enter the 6-digit PIN shown in the Plix desktop app",
        style = MaterialTheme.typography.bodyLarge,
        color = Color(PlixDesignTokens.TextSecondary),
      )

      ServerCard(
        serverLabel = serverLabel,
        serverUrl = serverUrl,
        discoveredAutomatically = !manualServerEntry,
      )

      if (manualServerEntry) {
        BasicTextField(
          value = serverUrl,
          onValueChange = onServerUrlChange,
          singleLine = true,
          cursorBrush = SolidColor(MaterialTheme.colorScheme.onSurface),
          textStyle =
            MaterialTheme.typography.bodyLarge.copy(
              color = MaterialTheme.colorScheme.onSurface,
            ),
          modifier = Modifier.width(520.dp),
          decorationBox = { inner ->
            Column {
              Text(text = "Server address", style = MaterialTheme.typography.labelLarge)
              inner()
            }
          },
        )
      } else {
        Button(
          onClick = onManualServerEntry,
          scale = plixButtonScale(),
          shape = plixButtonShape(),
          border = plixButtonBorder(),
          glow = plixButtonGlow(),
        ) {
          Text("Enter address manually")
        }
      }

      PinDigitDisplay(pinEntry = pinEntry)

      Box(modifier = Modifier.focusRequester(pinFocus)) {
        PinPad(
          onDigit = onPinDigit,
          onBackspace = onPinBackspace,
        )
      }

      Button(
        onClick = { namingDevice = true },
        enabled = !busy && pinEntry.canSubmit && serverUrl.isNotBlank(),
        scale = plixButtonScale(),
        shape = plixButtonShape(),
        border = plixButtonBorder(),
        glow = plixButtonGlow(),
      ) {
        Text(if (busy) "Pairing…" else "Pair")
      }

      Text(
        text = "This TV will appear on the PC as your chosen name (type: tv)",
        style = MaterialTheme.typography.bodyMedium,
        color = Color(PlixDesignTokens.TextMuted),
      )

      if (error != null) {
        Text(
          text = error,
          style = MaterialTheme.typography.bodyMedium,
          color = Color(PlixDesignTokens.Danger),
        )
      }
    }
  }
}

@Composable
private fun ServerCard(
    serverLabel: String,
    serverUrl: String,
    discoveredAutomatically: Boolean,
    modifier: Modifier = Modifier,
) {
    Card(
        onClick = {},
        modifier = modifier.width(520.dp),
        scale = plixCardScale(),
        shape = plixCardShape(),
        border = plixCardBorder(),
        glow = plixCardGlow(),
    ) {
        Column(
            modifier = Modifier.padding(PlixDesignTokens.SpaceLg.dp),
            verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp),
        ) {
            Text(text = "Server", style = MaterialTheme.typography.labelLarge)
            Text(text = serverLabel, style = MaterialTheme.typography.headlineSmall)
            Text(
                text = serverUrl,
                style = MaterialTheme.typography.bodyMedium,
                color = Color(PlixDesignTokens.TextSecondary),
            )
            Text(
                text =
                    if (discoveredAutomatically) {
                        "Found automatically on your network"
                    } else {
                        "Using a manually entered address"
                    },
                style = MaterialTheme.typography.bodySmall,
                color = Color(PlixDesignTokens.TextMuted),
            )
        }
    }
}

@Composable
private fun PinDigitDisplay(
    pinEntry: PinEntryState,
    modifier: Modifier = Modifier,
) {
    val boxShape = RoundedCornerShape(PlixDesignTokens.RadiusMd.dp)
    Row(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp),
    ) {
        repeat(PinEntryState.PIN_LENGTH) { index ->
            val digit = pinEntry.digits.getOrNull(index)?.toString() ?: ""
            val filled = digit.isNotEmpty()
            Box(
                modifier =
                    Modifier
                        .width(56.dp)
                        .height(64.dp)
                        .background(
                            color = Color(PlixDesignTokens.SurfaceRaised),
                            shape = boxShape,
                        )
                        .border(
                            width = 1.dp,
                            color = Color(PlixDesignTokens.Border),
                            shape = boxShape,
                        ),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = digit,
                    style = MaterialTheme.typography.headlineMedium,
                    color = if (filled) Color(PlixDesignTokens.TextPrimary) else Color(PlixDesignTokens.TextMuted),
                )
            }
        }
    }
}

@Composable
private fun DeviceNameStep(
    nameDraft: String,
    onNameDraftChange: (String) -> Unit,
    busy: Boolean,
    onConfirm: () -> Unit,
    onCancel: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val confirmFocus = remember { FocusRequester() }
    LaunchedEffect(Unit) {
        confirmFocus.requestFocus()
    }

    Column(
        modifier = modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceXl.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(text = "Name this TV", style = MaterialTheme.typography.displaySmall)
        Text(
            text = "Choose how this TV appears in Devices on the server",
            style = MaterialTheme.typography.bodyLarge,
            color = Color(PlixDesignTokens.TextSecondary),
        )
        BasicTextField(
            value = nameDraft,
            onValueChange = onNameDraftChange,
            singleLine = true,
            cursorBrush = SolidColor(MaterialTheme.colorScheme.onSurface),
            textStyle =
                MaterialTheme.typography.headlineSmall.copy(
                    color = MaterialTheme.colorScheme.onSurface,
                ),
            modifier = Modifier.width(520.dp),
            decorationBox = { inner ->
                Column {
                    Text(text = "TV name", style = MaterialTheme.typography.labelLarge)
                    inner()
                }
            },
        )
        Row(horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp)) {
            Button(
                onClick = onConfirm,
                enabled = !busy,
                modifier = Modifier.focusRequester(confirmFocus),
                scale = plixButtonScale(),
                shape = plixButtonShape(),
                border = plixButtonBorder(),
                glow = plixButtonGlow(),
            ) {
                Text(if (busy) "Pairing…" else "Pair with this name")
            }
            Button(
                onClick = onCancel,
                enabled = !busy,
                scale = plixButtonScale(),
                shape = plixButtonShape(),
                border = plixButtonBorder(),
                glow = plixButtonGlow(),
            ) {
                Text("Use generated name")
            }
        }
    }
}