package io.github.bwillou1.freeyourtv.ui

import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView
import io.github.bwillou1.freeyourtv.data.ChannelItem
import io.github.bwillou1.freeyourtv.data.ImageLoader

class ChannelAdapter(
    private val onFocus: (ChannelItem, Int) -> Unit,
    private val onClick: (ChannelItem, Int) -> Unit
) : RecyclerView.Adapter<ChannelAdapter.VH>() {

    private val items = ArrayList<ChannelItem>()

    fun submitList(next: List<ChannelItem>) {
        items.clear()
        items.addAll(next)
        notifyDataSetChanged()
    }

    fun getItems(): List<ChannelItem> = items

    fun append(item: ChannelItem) {
        if (items.any { it.id == item.id }) return
        items.add(item)
        notifyItemInserted(items.size - 1)
    }

    class VH(
        val container: FrameLayout,
        val logo: ImageView,
        val label: TextView
    ) : RecyclerView.ViewHolder(container)

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val ctx = parent.context
        val d = ctx.resources.displayMetrics.density
        val cardW = (192 * d).toInt()
        val cardH = (128 * d).toInt()
        val margin = (10 * d).toInt()

        val card = FrameLayout(ctx).apply {
            layoutParams = RecyclerView.LayoutParams(cardW, cardH).apply {
                setMargins(margin, margin, margin, margin)
            }
            isFocusable = true
            isFocusableInTouchMode = true
            background = cardBg(focused = false, d = d)
        }

        val inner = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding((14 * d).toInt(), (12 * d).toInt(), (14 * d).toInt(), (12 * d).toInt())
        }

        val logo = ImageView(ctx).apply {
            layoutParams = LinearLayout.LayoutParams((116 * d).toInt(), (56 * d).toInt()).apply {
                bottomMargin = (8 * d).toInt()
            }
            scaleType = ImageView.ScaleType.FIT_CENTER
        }

        val label = TextView(ctx).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
            gravity = Gravity.CENTER
            textSize = 14f
            setTextColor(Color.parseColor("#F4F4F5"))
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            maxLines = 2
            ellipsize = TextUtils.TruncateAt.END
        }

        inner.addView(logo)
        inner.addView(label)
        card.addView(inner, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ))
        return VH(card, logo, label)
    }

    override fun onBindViewHolder(holder: VH, position: Int) {
        val item = items[position]
        val d = holder.container.resources.displayMetrics.density
        holder.container.animate().cancel()
        val focused = holder.container.hasFocus()
        holder.container.scaleX = if (focused) 1.06f else 1f
        holder.container.scaleY = if (focused) 1.06f else 1f
        holder.container.background = cardBg(focused, d)

        holder.label.text = item.name
        if (item.logoUrl.isNullOrBlank()) {
            holder.logo.visibility = View.GONE
            holder.logo.setImageDrawable(null)
            holder.label.textSize = 16f
        } else {
            holder.logo.visibility = View.VISIBLE
            holder.label.textSize = 13f
            ImageLoader.load(
                target = holder.logo,
                url = item.logoUrl,
                maxDim = 220,
                preserveAlpha = true,
                onLoaded = {
                    holder.logo.visibility = View.VISIBLE
                    holder.label.textSize = 13f
                },
                onMissing = {
                    holder.logo.visibility = View.GONE
                    holder.label.textSize = 16f
                }
            )
        }

        holder.container.setOnFocusChangeListener { v, hasFocus ->
            v.animate().cancel()
            v.background = cardBg(hasFocus, d)
            v.animate()
                .scaleX(if (hasFocus) 1.06f else 1f)
                .scaleY(if (hasFocus) 1.06f else 1f)
                .setDuration(110L)
                .start()
            if (hasFocus) {
                val pos = holder.bindingAdapterPosition
                if (pos in items.indices) onFocus(items[pos], pos)
            }
        }
        holder.container.setOnClickListener {
            val pos = holder.bindingAdapterPosition
            if (pos in items.indices) onClick(items[pos], pos)
        }
    }

    override fun getItemCount(): Int = items.size

    private fun cardBg(focused: Boolean, d: Float): GradientDrawable {
        return GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = 14 * d
            setColor(if (focused) Color.parseColor("#27272A") else Color.parseColor("#18181BE0"))
            setStroke(
                if (focused) (2.5f * d).toInt() else (1f * d).toInt(),
                if (focused) Color.WHITE else Color.parseColor("#26FFFFFF")
            )
        }
    }
}
